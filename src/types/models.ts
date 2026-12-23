export interface Entry {
  id: string;
  raw_text?: string;
  raw_audio_url?: string;
  raw_image_url?: string;
  source: "text" | "voice" | "image";
  created_at: string; // ISO
  processed: boolean; // آیا پارس/طبقه‌بندی شده؟
}

export type ItemStatus = "open" | "in_progress" | "waiting" | "done" | "dropped" | "migrated";
export type TimeOfDay = "anytime" | "morning" | "day" | "evening";
export type ScheduleBucket = "week" | "month" | "someday";

export interface TaskHistoryEntry {
  at: string; // ISO
  text: string;
}

export interface Subtask {
  id: string;
  title: string;
  done: boolean;
}

export interface Task {
  id: string;
  entry_id: string | null; // null یعنی مستقیم ساخته شده، نه از dump
  box_id?: string | null; // شناسه باکس متعلق به آن
  title: string;
  description?: string;
  status: ItemStatus;
  waiting_until?: string | null; // تاریخ یا ISO پایان حالت «در انتظار»
  schedule_bucket?: ScheduleBucket | null; // زمان‌بندی منعطف: این هفته / این ماه / روزی
  time_of_day?: TimeOfDay; // دسته‌بندی زمانی روز: هر زمان / صبح / طول روز / عصر و شب
  due_date?: string; // تاریخ شمسی YYYY/MM/DD یا ISO YYYY-MM-DD
  due_time?: string; // زمان مثلا 10:30 یا 10:30-11:30
  deadline_date?: string; // مهلت نهایی (جدا از تاریخ انجام کار)
  duration_minutes?: number; // مدت زمان به دقیقه
  tracked_minutes?: number; // مجموع زمان ثبت‌شده توسط تایم‌تراکر
  archived?: boolean;
  archived_at?: string;
  priority?: 1 | 2 | 3; // ! / !! / !!!
  tag_ids: string[];
  recurrence_rule?: string; // RRULE-like string یا "daily", "weekly", "every:2:week", etc.
  recurrence_start_date?: string; // تاریخ شروع تکرار (YYYY/MM/DD)
  recurrence_end_date?: string | null; // تاریخ پایان تکرار (YYYY/MM/DD) یا null
  recurrence_end_count?: number | null; // پایان پس از N بار انجام
  is_habit?: boolean; // نمایش در صفحه عادت‌ها و محاسبه زنجیره (Streak)
  done_dates?: string[]; // تاریخ‌هایی که این تسک تکرارشونده در آن‌ها انجام شده است
  deleted_dates?: string[]; // تاریخ‌هایی که این تسک تکرارشونده در آن‌ها حذف/لغو شده است
  migrated_from_id?: string; // زنجیره‌ی تاریخچه‌ی migrate
  pinned?: boolean;
  reminder?: string | null;
  location?: string;
  /** The note where this task was created inline, for live two-way sync. */
  source_note_id?: string | null;
  subtasks?: Subtask[]; // زیرکارهای داخل همان تسک
  linked_note_ids?: string[]; // یادداشت‌های مرتبط با این تسک
  history?: TaskHistoryEntry[]; // تاریخچه تغییرات کار
  /** Column of the owning project's board, when it has one. */
  board_column_id?: string;
  image_url?: string;
  icon?: string;
  order?: number;
  created_at: string;
  updated_at: string;
}

export interface EventItem {
  id: string;
  entry_id: string | null;
  box_id?: string | null;
  title: string;
  start_at: string; // زمان شروع مثلا 12:00 یا تاریخ-زمان
  end_at?: string;
  color?: string; // رنگ اختصاصی رویداد
  recurrence_rule?: string; // مثلا «هر روز» یا «هر هفته»
  location?: string;
  notes?: string;
  reminder?: string | null;
  linked_note_ids?: string[];
  tag_ids: string[];
  created_at: string;
  updated_at: string;
}

export interface Note {
  id: string;
  entry_id: string | null;
  box_id?: string | null; // شناسه باکس متعلق به آن
  type: "note" | "idea" | "link";
  title: string;
  body: string;
  /** BlockNote block JSON; keeps custom blocks (like embedded tasks) intact. */
  body_json?: string;
  description?: string;
  color?: string; // pastel color hex code or class
  icon?: string; // emoji shown above the title, Notion-style
  cover?: string; // note cover image path, color preset id from noteTheme, or an image data URL
  background?: string; // full-page backdrop behind the floating note sheet (image path, preset id, or data URL)
  date_key?: string; // e.g. "1404/10/30"
  reminder?: string | null;
  url?: string; // Save-for-later URL when type === 'link'
  url_domain?: string;
  url_image?: string;
  linked_event_ids?: string[];
  tag_ids: string[];
  pinned?: boolean;
  archived?: boolean;
  archived_at?: string;
  created_at: string;
  updated_at: string;
}

export interface Habit {
  id: string;
  title: string;
  recurrence_rule: string;
  log: { date: string; done: boolean }[];
  created_at: string;
}

export interface Tag {
  id: string;
  name: string;
  /** What the tag is for; shown on its page and card. */
  description?: string;
  /** Palette id from components/tags/tagTheme. */
  color?: string;
  /** Note background preset id, or an uploaded image data URL. */
  cover?: string;
  /** Pinned tags sit above the rest of the gallery. */
  pinned?: boolean;
  /** `inline` tags came from a # mention and disappear when unreferenced. */
  source: "manual" | "ai" | "inline";
  created_at?: string;
  updated_at?: string;
}

export type BoxKind = 'folder' | 'project' | 'goal';
export type BoxStatus = 'idea' | 'active' | 'paused' | 'done';
export type BoardColor = 'gray' | 'blue' | 'amber' | 'green' | 'rose';
export type BoxViewLayout = 'cards' | 'list' | 'table' | 'board';

export interface BoxFilterRule {
  /** 'assigned' = items with this box_id; 'smart' = global filter; 'hybrid' = both. */
  scope: 'assigned' | 'smart' | 'hybrid';
  includeSubBoxes?: boolean;
  itemTypes?: Array<'task' | 'note' | 'event' | 'link'>;
  tagIds?: string[];
  statuses?: ItemStatus[];
  priority?: Array<1 | 2 | 3>;
  dateRange?: 'all' | 'today' | 'upcoming' | 'overdue' | 'unscheduled';
}

export interface BoxViewConfig {
  id: string;
  title: string;
  layout: BoxViewLayout;
  filter?: BoxFilterRule;
  groupBy?: 'none' | 'status' | 'priority' | 'tag' | 'date' | 'type' | 'box';
  sortBy?: 'manual' | 'updated' | 'created' | 'due_date' | 'priority' | 'title';
  sortDir?: 'asc' | 'desc';
  visibleProperties?: string[];
}

export interface BoardColumn {
  id: string;
  title: string;
  color: BoardColor;
  /** Landing a card here completes it. */
  is_done?: boolean;
}

export interface Box {
  id: string;
  parent_id?: string | null;
  title: string;
  /** Unset means an ordinary folder, which is what every older box is. */
  kind?: BoxKind;
  status?: BoxStatus;
  progress_mode?: 'auto' | 'manual';
  manual_progress?: number;
  board_columns?: BoardColumn[];
  image: string; // e.g. "/Boxs/Box 1.png"
  cover?: string;
  background?: string;
  icon?: string; // e.g. "RiSunLine", "RiYoutubeLine"
  icon_color?: string;
  badge_icon?: string; // e.g. "RiGroupLine"
  badge_color?: string;
  description?: string;
  color?: string; // e.g. color preset or hex
  filter_rule?: BoxFilterRule;
  views?: BoxViewConfig[];
  default_view_id?: string;
  is_system?: boolean;
  order?: number;
  created_at: string;
  updated_at: string;
}

export interface Relation {
  id: string;
  entry_id_1: string;
  entry_id_2: string;
  relation_type: "shared_tag" | "manual_link" | "ai_suggested";
  created_at: string;
}

export type StreamItem = 
  | ({ itemType: "task" } & Task)
  | ({ itemType: "event" } & EventItem)
  | ({ itemType: "note" } & Note);

export interface TaskFilter {
  status?: ItemStatus | ItemStatus[];
  due_date?: string;
  older_than_days?: number;
  search_query?: string;
  tag_id?: string;
  box_id?: string | null;
  includeArchived?: boolean;
  onlyArchived?: boolean;
}

export interface FocusSession {
  id: string;
  task_id?: string | null;
  task_title?: string;
  date_key: string;
  start_at: string;
  end_at: string;
  duration_minutes: number;
  completed: boolean;
  created_at: string;
}

export type DocumentVersionCause = "autosave" | "manual" | "restore";

/**
 * One immutable snapshot of a document. Restoring writes a new version, so the
 * history is append-only and never loses what a person actually wrote.
 * `actor_*` is recorded now and becomes meaningful when documents go shared.
 */
export interface DocumentVersion {
  id: string;
  entity_type: "note" | "task";
  entity_id: string;
  title: string;
  body: string;
  body_json?: string;
  actor_id: string | null;
  actor_name: string | null;
  cause: DocumentVersionCause;
  created_at: string;
}

export type CustomViewLayout = "cards" | "list" | "table" | "board";
export type CustomViewGroupBy = "none" | "due" | "status" | "priority" | "box" | "tag";
export type CustomViewSortField = "due" | "priority" | "updated" | "created" | "title";

export interface CustomView {
  id: string;
  title: string;
  icon?: string;
  scope: "global" | "box" | "tag";
  scope_id?: string | null;
  layout: CustomViewLayout;
  groupBy: CustomViewGroupBy;
  sortBy: { field: CustomViewSortField; dir: "asc" | "desc" }[];
  filters: {
    types?: Array<"task" | "note" | "event">;
    statuses?: ItemStatus[];
    due?: "all" | "overdue" | "today" | "tomorrow" | "this_week" | "upcoming" | "no_date";
    priorities?: Array<1 | 2 | 3>;
    tagIds?: string[];
    boxIds?: string[];
    hideCompleted?: boolean;
  };
  visibleFields?: string[];
  pinned_to_sidebar?: boolean;
  created_at: string;
  updated_at: string;
}

export interface StoredCollectionRecord {
  id: string;
  payload: string; // serialized Collection schema & rows
  updated_at: string;
}

