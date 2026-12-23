import { boxRepo, noteRepo, tagRepo, taskRepo } from '@/repositories';
import { getTodayJalaliKey } from './jalali';
import { isDemoMode } from './demoMode';

/**
 * Guest onboarding.
 *
 * The app is offline-first, so a first-time guest gets a small, honest starter
 * set that teaches the product instead of a pile of unrelated "demo" content.
 * Signed-in users (including someone who is currently offline) never get it:
 * their local database is their own data.
 */

const LEGACY_SEED_FLAG = 'second_brain_demo_seeded';
const ONBOARDING_FLAG = 'second_brain_onboarding_seeded_v1';
export const SAMPLE_TAG_NAME = 'نمونه';
const SAMPLE_BOX_TITLE = 'راهنمای جعبه';

const LEGACY_TASK_TITLES = new Set([
  'تکمیل دیزاین تسک در روزا',
  'بررسی فیدبک‌های کاربر',
  'تمدید اشتراک سرور و هاست',
  'آماده‌سازی خروجی نهایی',
]);

const LEGACY_NOTE_TITLE_PREFIXES = ['گاهی وقت‌ها احساس می‌کنم'];

const LEGACY_BOX_TITLES = new Set(['روزنوشت‌ها', 'یوتیوب', 'دستور غذا', 'روزا']);

const hasStoredAuthSession = (): boolean => {
  if (typeof localStorage === 'undefined') return false;
  try {
    return Object.keys(localStorage).some(
      (key) => key.startsWith('sb-') && key.endsWith('-auth-token')
    );
  } catch {
    return false;
  }
};

const isSignedIn = async (): Promise<boolean> => {
  // The storage check works offline and covers an expired token; getSession()
  // is the authoritative local answer when storage is readable.
  if (hasStoredAuthSession()) return true;

  try {
    const { supabase } = await import('./supabase');
    const { data } = await supabase.auth.getSession();
    return Boolean(data.session);
  } catch {
    return false;
  }
};

/**
 * Earlier builds seeded a personal-looking demo set for guests. Remove only
 * those exact records once, so real content the user added is untouched.
 */
const removeLegacyDemoData = async (): Promise<boolean> => {
  if (typeof localStorage === 'undefined') return false;
  const flagged = localStorage.getItem(LEGACY_SEED_FLAG) === 'true';

  try {
    const [tasks, notes, boxes] = await Promise.all([
      taskRepo.list(),
      noteRepo.list(),
      boxRepo.list(),
    ]);

    const legacyTasks = tasks.filter((task) => LEGACY_TASK_TITLES.has(task.title));
    const legacyNotes = notes.filter((note) =>
      LEGACY_NOTE_TITLE_PREFIXES.some((prefix) => note.title.startsWith(prefix))
    );
    const legacyBoxes = boxes.filter((box) => LEGACY_BOX_TITLES.has(box.title));

    // The saved flag is the normal path. The title set is a fallback for a
    // profile whose localStorage was reset while the old records remained.
    const looksSeeded = legacyTasks.length >= 4 && legacyBoxes.length >= 3;
    if (!flagged && !looksSeeded) return false;

    await Promise.all([
      ...legacyTasks.map((task) => taskRepo.softDelete(task.id)),
      ...legacyNotes.map((note) => noteRepo.softDelete(note.id)),
      ...legacyBoxes.map((box) => boxRepo.delete(box.id)),
    ]);

    localStorage.removeItem(LEGACY_SEED_FLAG);

    return legacyTasks.length + legacyNotes.length + legacyBoxes.length > 0;
  } catch (error) {
    console.warn('Failed to clear legacy demo data:', error);
    return false;
  }
};

/** The seeded guide tasks, and the board lane each one belongs to. */
const GUIDE_TASK_COLUMNS: Record<string, string> = {
  'این کار انجام شده است': 'done',
  'یک کار تازه برای امروز بساز': 'doing',
  'برای این کار یک زیرکار اضافه کن': 'later',
  'یادداشت راهنما را باز کن': 'later',
};

/**
 * Older guests got the guide as a plain box and four unlinked tasks. Make it the
 * project it was meant to be, without touching anything the person changed:
 * only a kind that is still unset and tasks that still have no box are filled.
 */
async function healGuideProject(): Promise<boolean> {
  try {
    const guide = (await boxRepo.list()).find((box) => box.title === 'راهنمای جعبه');
    if (!guide) return false;

    let changed = false;
    if (!guide.kind) {
      await boxRepo.update(guide.id, { kind: 'project', status: guide.status ?? 'active' });
      changed = true;
    }

    const tasks = await taskRepo.list();
    for (const task of tasks) {
      const column = GUIDE_TASK_COLUMNS[task.title];
      if (!column || task.box_id) continue;
      await taskRepo.update(task.id, { box_id: guide.id, board_column_id: column });
      changed = true;
    }

    return changed;
  } catch (error) {
    console.warn('Failed to heal the guide project:', error);
    return false;
  }
}

let onboardingRun: Promise<boolean> | null = null;

/**
 * Guard against two mounts (or two windows) racing through the empty-database
 * check and seeding the same starter set twice.
 */
export function checkAndSeedOnboarding(): Promise<boolean> {
  if (!onboardingRun) {
    onboardingRun = runOnboardingSeed().finally(() => {
      onboardingRun = null;
    });
  }
  return onboardingRun;
}

async function runOnboardingSeed(): Promise<boolean> {
  if (typeof localStorage === 'undefined') return false;
  // The demo workspace brings its own content; the guest guide is not wanted.
  if (isDemoMode()) return false;
  if (await isSignedIn()) return false;

  const cleaned = await removeLegacyDemoData();
  const healed = await healGuideProject();

  // Do not silently seed new guests — let the 4-step Onboarding tour decide
  // whether the user wants sample data or a clean workspace.
  return cleaned || healed;
}

/**
 * Checks whether the workspace currently contains any sample items tagged with
 * `نمونه` or the sample guide project box.
 */
export async function hasSampleWorkspace(): Promise<boolean> {
  try {
    const [tags, tasks, notes, boxes] = await Promise.all([
      tagRepo.listAll(),
      taskRepo.list({ includeArchived: true }),
      noteRepo.list({ includeArchived: true }),
      boxRepo.list(),
    ]);
    const sampleTag = tags.find((t) => t.name === SAMPLE_TAG_NAME);
    if (sampleTag) {
      const hasTaggedTask = tasks.some((t) => t.tag_ids.includes(sampleTag.id));
      const hasTaggedNote = notes.some((n) => n.tag_ids.includes(sampleTag.id));
      if (hasTaggedTask || hasTaggedNote) return true;
    }
    return boxes.some((b) => b.title === SAMPLE_BOX_TITLE);
  } catch {
    return false;
  }
}

/**
 * Seeds a clean, realistic sample workspace tagged with `نمونه` so the user
 * can explore projects, subtasks, linked notes, and habits, then delete all
 * sample records in one click without touching their own data.
 */
export async function seedSampleWorkspace(): Promise<boolean> {
  try {
    const todayKey = getTodayJalaliKey();
    const tag = await tagRepo.getOrCreate(SAMPLE_TAG_NAME, 'manual');
    const existingBoxes = await boxRepo.list();
    let guideBox = existingBoxes.find((b) => b.title === SAMPLE_BOX_TITLE);
    if (!guideBox) {
      guideBox = await boxRepo.create({
        title: SAMPLE_BOX_TITLE,
        image: 'Box 2.png',
        order: 0,
        kind: 'project',
        status: 'active',
      });
    }

    const guideNote = await noteRepo.create({
      entry_id: null,
      box_id: guideBox.id,
      type: 'note',
      title: 'جعبه چطور کار می‌کند؟',
      body: [
        'این یادداشت را باز نگه دار و قدم‌به‌قدم امتحان کن:',
        '',
        '• در «امروز» دکمه + یا میان‌بر T یک کار تازه می‌سازد.',
        '• روی هر کار کلیک کن تا در پنل کناری باز شود و زیرکار، مهلت نهایی یا یادداشت پیوندشده اضافه کنی.',
        '• در «تقویم» بین نمای هفته، ماه و سال جابه‌جا شو.',
        '• هر وقت خواستی، از تنظیمات ▸ عمومی با یک کلیک تمام داده‌های دارای برچسب «نمونه» را پاک کن.',
      ].join('\n'),
      icon: '👋',
      pinned: true,
      tag_ids: [tag.id],
    });

    await taskRepo.create({
      entry_id: null,
      box_id: guideBox.id,
      title: 'این کار انجام شده است',
      description: 'تیک کنار عنوان را بردار تا ببینی چطور به حالت باز برمی‌گردد.',
      status: 'done',
      done_dates: [todayKey],
      due_date: todayKey,
      time_of_day: 'anytime',
      priority: 1,
      tag_ids: [tag.id],
      subtasks: [],
      board_column_id: 'done',
    });

    await taskRepo.create({
      entry_id: null,
      box_id: guideBox.id,
      title: 'یک کار تازه برای امروز بساز',
      description:
        'از دکمه + افزودن کار یا میان‌بر T استفاده کن. می‌توانی اولویت، زمان و برچسب را مستقیم داخل متن بنویسی.',
      status: 'open',
      due_date: todayKey,
      time_of_day: 'morning',
      priority: 3,
      tag_ids: [tag.id],
      subtasks: [],
      board_column_id: 'doing',
    });

    await taskRepo.create({
      entry_id: null,
      box_id: guideBox.id,
      title: 'برای این کار یک زیرکار اضافه کن',
      description:
        'کار را در پنل کناری باز کن و در بخش «زیرکارها» اولین قدم کوچک را بنویس.',
      status: 'open',
      due_date: todayKey,
      time_of_day: 'day',
      priority: 2,
      tag_ids: [tag.id],
      subtasks: [{ id: crypto.randomUUID(), title: 'یک قدم کوچک بنویس', done: false }],
    });

    await taskRepo.create({
      entry_id: null,
      box_id: guideBox.id,
      title: 'یادداشت راهنما را باز کن',
      description:
        'این کار به یادداشت «جعبه چطور کار می‌کند؟» پیوند خورده است. روی عنوان یادداشت بزن تا در پنل کناری باز شود.',
      status: 'open',
      due_date: todayKey,
      time_of_day: 'evening',
      priority: 1,
      tag_ids: [tag.id],
      linked_note_ids: [guideNote.id],
      subtasks: [],
      board_column_id: 'later',
    });

    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(ONBOARDING_FLAG, 'true');
    }
    try {
      window.dispatchEvent(new Event('task-updated'));
      window.dispatchEvent(new Event('box:data-changed'));
    } catch {}
    return true;
  } catch (error) {
    console.warn('Failed to seed sample workspace:', error);
    return false;
  }
}

/**
 * Deletes every task, note, and the guide box created by `seedSampleWorkspace`
 * (identified via the `نمونه` tag), leaving all user-created items untouched.
 */
export async function clearSampleWorkspace(): Promise<number> {
  try {
    const [tags, tasks, notes, boxes] = await Promise.all([
      tagRepo.listAll(),
      taskRepo.list({ includeArchived: true }),
      noteRepo.list({ includeArchived: true }),
      boxRepo.list(),
    ]);

    const sampleTag = tags.find((t) => t.name === SAMPLE_TAG_NAME);
    const sampleTasks = sampleTag
      ? tasks.filter((t) => t.tag_ids.includes(sampleTag.id))
      : [];
    const sampleNotes = sampleTag
      ? notes.filter((n) => n.tag_ids.includes(sampleTag.id))
      : [];
    const sampleBoxes = boxes.filter((b) => b.title === SAMPLE_BOX_TITLE);

    await Promise.all([
      ...sampleTasks.map((t) => taskRepo.softDelete(t.id)),
      ...sampleNotes.map((n) => noteRepo.softDelete(n.id)),
      ...sampleBoxes.map((b) => boxRepo.delete(b.id)),
    ]);

    if (sampleTag) {
      const { db } = await import('@/lib/db/dexie');
      await db.tags.delete(sampleTag.id).catch(() => {});
    }

    try {
      window.dispatchEvent(new Event('task-updated'));
      window.dispatchEvent(new Event('box:data-changed'));
    } catch {}

    return sampleTasks.length + sampleNotes.length + sampleBoxes.length;
  } catch (error) {
    console.warn('Failed to clear sample workspace:', error);
    return 0;
  }
}
