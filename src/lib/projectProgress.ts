import type { BoardColor, BoardColumn, Box, Task } from '@/types/models';

export type { BoardColor, BoardColumn };

export interface ProjectProgress {
  done: number;
  open: number;
  total: number;
  /** null when the project has no countable tasks at all. */
  percent: number | null;
}

export const BOARD_COLORS: BoardColor[] = ['gray', 'blue', 'amber', 'green', 'rose'];

/** The three columns a project starts with; "انجام‌شده" closes the card. */
export const defaultBoardColumns = (): BoardColumn[] => [
  { id: 'later', title: 'بعداً', color: 'gray' },
  { id: 'doing', title: 'در حال انجام', color: 'blue' },
  { id: 'done', title: 'انجام‌شده', color: 'green', is_done: true },
];

export const boxBoardColumns = (box: Pick<Box, 'board_columns'>): BoardColumn[] =>
  box.board_columns && box.board_columns.length ? box.board_columns : defaultBoardColumns();

/** Done once, however it was ticked (recurring tasks carry their dates). */
export const isTaskCompleted = (task: Task): boolean =>
  task.status === 'done' ||
  (Boolean(task.recurrence_rule && task.recurrence_rule !== 'none') &&
    (task.done_dates?.length ?? 0) > 0);

/** Dropped and migrated copies are not part of the work a project is measured by. */
const isCountable = (task: Task) => task.status !== 'dropped' && task.status !== 'migrated';

export const computeProgress = (tasks: Task[]): ProjectProgress => {
  const counted = tasks.filter(isCountable);
  const done = counted.filter(isTaskCompleted).length;
  const total = counted.length;
  return {
    done,
    open: total - done,
    total,
    percent: total ? Math.round((done / total) * 100) : null,
  };
};

/** The box and every box nested under it, used by a goal's rollup. */
export const collectBoxSubtree = (boxId: string, boxes: Box[]): string[] => {
  const ids = [boxId];
  for (let index = 0; index < ids.length; index += 1) {
    boxes.forEach((box) => {
      if (box.parent_id === ids[index]) ids.push(box.id);
    });
  }
  return ids;
};

/**
 * A project is measured by its own tasks. A goal is measured by every task in
 * the boxes below it, so making a project a child of a goal is enough.
 */
export const projectTasksOf = (box: Box, tasks: Task[], boxes: Box[]): Task[] => {
  const ids = new Set(box.kind === 'goal' ? collectBoxSubtree(box.id, boxes) : [box.id]);
  return tasks.filter((task) => Boolean(task.box_id) && ids.has(task.box_id as string));
};

export const projectProgressOf = (box: Box, tasks: Task[], boxes: Box[]): ProjectProgress => {
  const auto = computeProgress(projectTasksOf(box, tasks, boxes));
  if (box.progress_mode === 'manual' && typeof box.manual_progress === 'number') {
    return { ...auto, percent: Math.max(0, Math.min(100, Math.round(box.manual_progress))) };
  }
  return auto;
};

/** Small label used on cards and in the sidebar. */
export const progressCaption = (progress: ProjectProgress): string => {
  if (progress.percent === null) return 'بدون کار';
  return `${progress.percent}٪`;
};

export const kindLabel = (kind: Box['kind']): string => {
  if (kind === 'goal') return 'هدف';
  if (kind === 'project') return 'پروژه';
  return 'پوشه';
};

export const statusLabel = (status: Box['status']): string => {
  if (status === 'idea') return 'ایده';
  if (status === 'paused') return 'متوقف';
  if (status === 'done') return 'تمام‌شده';
  return 'در جریان';
};
