import React, { useEffect, useState } from 'react';
import type { Task, Tag, TimeOfDay, Note } from '@/types/models';
import { taskRepo, noteRepo } from '@/repositories';
import {
  getTodayJalaliKey,
  getTaskOverdueDays,
  addJalaliDays,
  nextWeekendFrom,
  formatTaskDateDisplay,
  formatTaskTimeRange,
  toPersianDigits,
} from '@/lib/jalali';
import { getHabitStats } from '@/lib/habits';
import { formatRecurrenceDisplay } from '@/lib/recurrence';
import { RepeatHabitPopover, type RepeatHabitPatch } from '@/components/task/RepeatHabitPopover';
import { InlineDatePopover } from '@/components/calendar/InlineDatePopover';
import { cn, getTaskPencilPattern } from '@/lib/utils';
import { toast } from '@/lib/toast';
import { stripMarkdownForPreview } from '@/lib/markdown';
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger,
  MenuSectionLabel,
} from '@/components/ui/context-menu';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { TaskEditModal } from '@/components/task/LazyTaskEditModal';
import { RecurringDeleteSheet } from '@/components/task/RecurringDeleteSheet';
import { DeleteConfirmSheet } from '@/components/common/DeleteConfirmSheet';
import { JalaliDatePicker } from '@/components/calendar/LazyJalaliDatePicker';
import { useIsMobile } from '@/lib/device';
import { useNotebook } from '@/components/notebook/NotebookContext';
import { TagChip } from '@/components/tags/TagChip';
import { openTagPage } from '@/lib/tagNavigation';
import { HugeiconsIcon } from '@hugeicons/react';
import {
  Clock01Icon,
  Sun01Icon,
} from '@hugeicons/core-free-icons';
import { MorningSunriseIcon, EveningMoonIcon } from './timeOfDayConfig';
import {
  RiArchiveLine,
  RiCheckLine,
  RiMoreLine,
  RiDeleteBinLine,
  RiCalendarEventLine,
  RiEditLine,
  RiFileCopyLine,
  RiFireLine,
  RiFlagLine,
  RiFlagFill,
  RiFolderLine,
  RiInboxLine,
  RiPriceTag3Line,
  RiSunLine,
  RiCloudyLine,
  RiCalendarLine,
  RiUmbrellaLine,
  RiForbid2Line,
  RiPushpin2Line,
  RiPushpin2Fill,
  RiRepeatLine,
  RiStickyNoteLine,
  RiTimeLine,
  RiTimerLine,
} from '@remixicon/react';
import { playTaskDoneSound } from '@/lib/sound';
import { requestFocusTask } from '@/components/focus/focusBus';
import { useSidePanelOptional } from '@/components/shell/SidePanelContext';

interface TaskItemRowProps {
  task: Task;
  tagsMap?: Record<string, Tag>;
  currentDateKey?: string;
  onStatusChanged: () => void;
  onMigrate?: (taskId: string) => void;
  draggable?: boolean;
  onDragStart?: (e: React.DragEvent) => void;
  onDragOver?: (e: React.DragEvent) => void;
  onDragEnd?: (e: React.DragEvent) => void;
  onDrop?: (e: React.DragEvent) => void;
  isNewlyAdded?: boolean;
  isLast?: boolean;
  /** Denser card for tight calendar grids (week view): smaller title and meta. */
  compact?: boolean;
  /** Set on cards rendered inside their own note, where the note chip is redundant. */
  hideNoteLink?: boolean;
  /** Show the task own steps under the title (note lists, not the day stream). */
  showSubtasks?: boolean;
  /** Open a host surface (e.g. the side peek) instead of the built-in edit modal. */
  onOpen?: (task: Task) => void;
  /** Optional box title to display as a compact metadata pill. */
  boxLabel?: string;
  /** Enables Woday-style circular multi-select indicator on the card. */
  selectable?: boolean;
  /** True when the parent view currently has >= 1 task selected. */
  selectionMode?: boolean;
  /** Whether this task is currently selected in multi-select mode. */
  selected?: boolean;
  /** Called when user toggles multi-select on this task. */
  onToggleSelect?: (taskId: string, shiftKey?: boolean) => void;
  className?: string;
}

const formatDurationShort = (minutes?: number): string | null => {
  if (!minutes || minutes <= 0) return null;
  if (minutes < 60) return `${toPersianDigits(minutes)} دقیقه`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m > 0 ? `${toPersianDigits(h)} ساعت و ${toPersianDigits(m)} د` : `${toPersianDigits(h)} ساعت`;
};

export const TaskItemRow: React.FC<TaskItemRowProps> = React.memo(({

  task,
  tagsMap,
  currentDateKey,
  onStatusChanged,
  onMigrate,
  draggable,
  onDragStart,
  onDragOver,
  onDragEnd,
  onDrop,
  isNewlyAdded = false,
  isLast = false,
  compact = false,
  hideNoteLink = false,
  showSubtasks = false,
  onOpen,
  boxLabel,
  selectable = false,
  selectionMode = false,
  selected = false,
  onToggleSelect,
  className = '',
}) => {
  const isMobile = useIsMobile();
  const sidePanel = useSidePanelOptional();
  const [editModalOpen, setEditModalOpen] = useState(false);

  const openTaskEditor = () => {
    if (onOpen) {
      onOpen(task);
      return;
    }
    if (sidePanel?.openTaskTab(task)) return;
    setEditModalOpen(true);
  };

  const handleCardClick = (e: React.MouseEvent) => {
    if (selectable && onToggleSelect && (selectionMode || e.ctrlKey || e.metaKey || e.shiftKey)) {
      e.preventDefault();
      e.stopPropagation();
      onToggleSelect(task.id, e.shiftKey);
      return;
    }
    openTaskEditor();
  };
  const [contextMenuOpen, setContextMenuOpen] = useState(false);
  const [mobileActionsOpen, setMobileActionsOpen] = useState(false);
  const [datePickerOpen, setDatePickerOpen] = useState(false);
  const [repeatPopoverOpen, setRepeatPopoverOpen] = useState(false);
  const [recurringDeleteOpen, setRecurringDeleteOpen] = useState(false);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [isCompleting, setIsCompleting] = useState(false);
  const { openNote, boxes: notebookBoxes, tagsMap: notebookTagsMap } = useNotebook();
  const [linkedNote, setLinkedNote] = useState<Note | null>(null);
  const effectiveTagsMap = tagsMap && Object.keys(tagsMap).length > 0 ? tagsMap : notebookTagsMap;
  const allTagsList = Object.values(effectiveTagsMap || {});
  const resolvedBoxLabel =
    boxLabel ?? (task.box_id ? notebookBoxes.find((b) => b.id === task.box_id)?.title : undefined);
  const linkedNoteId = task.linked_note_ids?.[0];
  const isDone = task.status === 'done' || isCompleting;
  const isPinned = !!task.pinned;
  const isRecurring = Boolean(task.recurrence_rule && task.recurrence_rule !== 'none');
  const todayKey = getTodayJalaliKey();
  const tomorrowKey = addJalaliDays(todayKey, 1);
  const nextWeekKey = addJalaliDays(todayKey, 7);
  const weekendKey = nextWeekendFrom(todayKey);
  const recurringTime = isRecurring
    ? formatTaskTimeRange(task.due_time, task.duration_minutes)
    : null;
  const dateDisplay = isRecurring
    ? null
    : formatTaskDateDisplay(
        task.due_date,
        currentDateKey || todayKey,
        isPinned,
        task.due_time,
        task.duration_minutes
      );
  const overdueDays =
    !isDone && !isRecurring && task.due_date
      ? getTaskOverdueDays(task.due_date, currentDateKey || todayKey)
      : 0;
  const isVeryOverdue = overdueDays > 7;
  const taskTags = (task.tag_ids || [])
    .map((id) => effectiveTagsMap?.[id])
    .filter((tag): tag is Tag => Boolean(tag));
  const visibleTaskTags = taskTags.slice(0, compact ? 2 : 3);
  const hiddenTaskTagCount = taskTags.length - visibleTaskTags.length;

  // The note this task belongs to, if any: shown as a quiet chip that opens it.
  useEffect(() => {
    if (!linkedNoteId) {
      setLinkedNote(null);
      return;
    }
    let cancelled = false;
    noteRepo
      .getById(linkedNoteId)
      .then((note) => {
        if (!cancelled) setLinkedNote(note ?? null);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [linkedNoteId]);

  const handleToggle = async () => {
    if (!isDone) {
      playTaskDoneSound();
      setIsCompleting(true);
      // Let the pencil strike land crisply before the item settles into done
      await new Promise((resolve) => setTimeout(resolve, 260));
      await taskRepo.toggleDone(task.id, currentDateKey || todayKey);
      setIsCompleting(false);
      onStatusChanged();
      toast.show('کار انجام شد');
    } else {
      await taskRepo.toggleDone(task.id, currentDateKey || todayKey);
      onStatusChanged();
    }
  };

  const handleTogglePin = async () => {
    await taskRepo.update(task.id, { pinned: !isPinned });
    onStatusChanged();
  };

  const handleSoftDelete = async () => {
    if (isRecurring) {
      setRecurringDeleteOpen(true);
      return;
    }
    setDeleteConfirmOpen(true);
  };

  const handleConfirmNormalDelete = async () => {
    await taskRepo.softDelete(task.id);
    onStatusChanged();
    toast.show('کار حذف شد');
  };

  const handleDeleteSingleOccurrence = async () => {
    await taskRepo.skipDate(task.id, currentDateKey || todayKey);
    onStatusChanged();
    toast.show('کار برای امروز حذف شد');
  };

  const handleDeleteAllOccurrences = async () => {
    await taskRepo.softDelete(task.id);
    onStatusChanged();
    toast.show('کار تکرارشونده حذف شد');
  };

  const handleDuplicate = async () => {
    await taskRepo.duplicate(task.id);
    onStatusChanged();
  };

  const handleQuickDate = async (newDate: string | null) => {
    if (newDate && !isRecurring) {
      await taskRepo.migrate(task.id, newDate);
    } else {
      await taskRepo.update(task.id, { due_date: newDate || undefined });
    }
    onStatusChanged();
  };

  const handleSetPriority = async (newPriority: 1 | 2 | 3 | undefined) => {
    await taskRepo.update(task.id, { priority: newPriority });
    onStatusChanged();
  };

  const handleSetTimeOfDay = async (newTimeOfDay: TimeOfDay) => {
    await taskRepo.update(task.id, { time_of_day: newTimeOfDay });
    onStatusChanged();
  };

  const handleSetBox = async (nextBoxId: string | null) => {
    await taskRepo.update(task.id, { box_id: nextBoxId });
    onStatusChanged();
  };

  const handleToggleTag = async (tagId: string) => {
    const current = task.tag_ids || [];
    const next = current.includes(tagId)
      ? current.filter((id) => id !== tagId)
      : [...current, tagId];
    await taskRepo.update(task.id, { tag_ids: next });
    onStatusChanged();
  };

  const handleArchive = async () => {
    await taskRepo.update(task.id, {
      archived: true,
      archived_at: new Date().toISOString(),
    });
    onStatusChanged();
    toast.show('کار بایگانی شد');
  };

  const handleSetDeadline = async (nextDeadline: string | undefined) => {
    await taskRepo.update(task.id, { deadline_date: nextDeadline });
    onStatusChanged();
  };

  const handleToggleSubtask = async (subtaskId: string) => {
    const next = (task.subtasks || []).map((item) =>
      item.id === subtaskId ? { ...item, done: !item.done } : item
    );
    await taskRepo.update(task.id, { subtasks: next });
    onStatusChanged();
  };

  return (
    <>
      <ContextMenu
        open={isMobile ? false : contextMenuOpen}
        onOpenChange={(open) => {
          if (isMobile) {
            setContextMenuOpen(false);
            return;
          }
          setContextMenuOpen(open);
        }}
      >
        <ContextMenuTrigger disabled={isMobile} asChild>
          <div
            data-menu-open={contextMenuOpen ? 'true' : undefined}
            data-very-overdue={isVeryOverdue ? 'true' : undefined}
            draggable={!isMobile && draggable}
            onDragStart={onDragStart}
            onDragOver={onDragOver}
            onDragEnd={onDragEnd}
            onDrop={onDrop}
            onContextMenu={(e) => {
              if (isMobile) {
                e.preventDefault();
                e.stopPropagation();
              }
            }}
            onClick={handleCardClick}
            className={cn(
              'task-item-card group relative w-full select-none rounded-2xl border transition-all duration-150',
              selected
                ? 'border-primary/45 bg-primary/[0.08] hover:bg-primary/[0.11] shadow-2xs'
                : isVeryOverdue
                ? 'border-destructive/25 bg-destructive/[0.06] hover:bg-destructive/[0.1]'
                : 'border-border/55 bg-card hover:border-border hover:bg-secondary/35',
              !isLast && 'mb-2',
              compact ? 'px-3 py-2.5' : 'px-3.5 py-3',
              draggable ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer',
              isDone && 'opacity-55',
              isNewlyAdded && 'animate-task-insert',
              className
            )}
          >
            {/* Phones have no right click: one quiet button opens the same actions. */}
            {isMobile && !compact && (
              <button
                type="button"
                onClick={(event) => {
                  event.stopPropagation();
                  setMobileActionsOpen(true);
                }}
                aria-label="کارهای بیشتر"
                className="absolute bottom-2 left-2 z-10 flex size-7 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground cursor-pointer"
              >
                <RiMoreLine className="size-4" />
              </button>
            )}
            <div className={cn('flex items-start w-full', compact ? 'gap-2' : 'gap-3')}>
              {/* 1. START in RTL: Circular priority-colored checkbox */}
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  handleToggle();
                }}
                className={`flex items-center justify-center shrink-0 mt-0.5 transition-colors cursor-pointer rounded-full border focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring ${
                  compact ? 'size-4' : 'size-5'
                } ${
                  isRecurring
                    ? 'border-dashed'
                    : 'border-solid'
                } ${
                  isDone
                    ? 'bg-primary border-primary text-primary-foreground border-solid'
                    : task.priority === 3
                    ? 'border-destructive hover:border-destructive/80 bg-card'
                    : task.priority === 2
                    ? 'border-amber-500 hover:border-amber-600 bg-card'
                    : task.priority === 1
                    ? 'border-blue-500 hover:border-blue-600 bg-card'
                    : 'border-muted-foreground/40 hover:border-foreground bg-card'
                }`}
                title={isDone ? 'بازگردانی' : 'انجام شد'}
              >
                {isDone && <RiCheckLine className="size-3.5 stroke-[2.5]" />}
              </button>

              {/* 2. Title + Description + Date */}
              <div className="flex flex-col flex-1 min-w-0 text-right">
                <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
                  {/* Pin icon if pinned */}
                  {isPinned && (
                    <span title="سنجاق‌شده" className="shrink-0 flex items-center text-primary">
                      <RiPushpin2Fill className="size-3.5 text-primary" />
                    </span>
                  )}

                  <h3
                    className={cn(
                      'font-medium leading-relaxed transition-colors break-words line-clamp-2',
                      compact ? 'text-[11.5px]' : 'text-[13.5px]'
                    )}
                  >
                    <span
                      className={cn(
                        isDone
                          ? ['pencil-strike', getTaskPencilPattern(task.id), 'text-muted-foreground font-normal']
                          : 'text-foreground'
                      )}
                    >
                      {stripMarkdownForPreview(task.title)}
                    </span>
                  </h3>
                </div>

                {/* Task Description if present */}
                {task.description && task.description.trim() && (
                  <p
                    className={cn(
                      'font-normal leading-relaxed mt-1 select-none break-words',
                      compact ? 'text-[10.5px] line-clamp-1' : 'text-[11.5px] leading-5 line-clamp-2'
                    )}
                  >
                    <span
                      className={cn(
                        isDone
                          ? ['pencil-strike', getTaskPencilPattern(task.id + '_desc'), 'text-muted-foreground/60']
                          : 'text-muted-foreground'
                      )}
                    >
                      {stripMarkdownForPreview(task.description)}
                    </span>
                  </p>
                )}

                {/* Subtasks, inline: the same steps shown in the task's own window. */}
                {showSubtasks && (task.subtasks?.length ?? 0) > 0 && (
                  <ul className="mt-1.5 flex w-full flex-col gap-1">
                    {(task.subtasks ?? []).map((subtask) => (
                      <li key={subtask.id} className="flex items-start gap-1.5">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            void handleToggleSubtask(subtask.id);
                          }}
                          aria-label={subtask.done ? 'بازگرداندن زیرکار' : 'انجام زیرکار'}
                          className={cn(
                            'mt-[3px] flex size-3.5 shrink-0 items-center justify-center rounded-[4px] border transition-colors cursor-pointer',
                            subtask.done
                              ? 'border-primary bg-primary text-primary-foreground'
                              : 'border-muted-foreground/40 hover:border-foreground'
                          )}
                        >
                          {subtask.done && <RiCheckLine className="size-2.5 stroke-[3]" />}
                        </button>
                        <span
                          className={cn(
                            'min-w-0 break-words text-[11px] leading-5',
                            subtask.done
                              ? 'text-muted-foreground/60 line-through'
                              : 'text-muted-foreground'
                          )}
                        >
                          {subtask.title}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}

                {/* Woday-style compact interactive metadata pills: Overdue, Date/Time, Duration, Repeat, Subtasks, Box, Tags, Linked Note */}
                {(() => {
                  const durationLabel = formatDurationShort(task.duration_minutes);
                  const repeatLabel = isRecurring ? formatRecurrenceDisplay(task.recurrence_rule) : '';
                  const habitStats = isRecurring && task.is_habit !== false ? getHabitStats(task, todayKey) : null;
                  const isWaiting = task.status === 'waiting';
                  const isInProgress = task.status === 'in_progress';
                  const waitingFollowUpDue =
                    isWaiting && Boolean(task.waiting_until) && (task.waiting_until || '') <= todayKey;
                  const handleSaveRepeatHabit = async (patch: RepeatHabitPatch) => {
                    await taskRepo.update(task.id, patch);
                    window.dispatchEvent(new Event('task-updated'));
                    window.dispatchEvent(new Event('box:data-changed'));
                    onStatusChanged();
                  };
                  const totalSubtasks = task.subtasks?.length ?? 0;
                  const doneSubtasks = task.subtasks?.filter((s) => s.done).length ?? 0;
                  const hasAnyMeta =
                    overdueDays > 0 ||
                    isWaiting ||
                    isInProgress ||
                    Boolean(task.deadline_date) ||
                    Boolean(dateDisplay) ||
                    Boolean(recurringTime) ||
                    Boolean(durationLabel) ||
                    Boolean(task.tracked_minutes) ||
                    Boolean(repeatLabel) ||
                    (!showSubtasks && totalSubtasks > 0) ||
                    Boolean(resolvedBoxLabel) ||
                    taskTags.length > 0 ||
                    Boolean(linkedNote && !hideNoteLink);

                  if (!hasAnyMeta) return null;

                  const handleInlineDateTime = async (dateKey: string | null, time?: string | null) => {
                    if (time !== undefined) {
                      await taskRepo.update(task.id, {
                        due_date: dateKey || undefined,
                        due_time: time || undefined,
                      });
                      onStatusChanged?.();
                      window.dispatchEvent(new Event('task-updated'));
                      window.dispatchEvent(new Event('box:data-changed'));
                    } else {
                      await handleQuickDate(dateKey);
                    }
                  };

                  return (
                    <div
                      className={cn(
                        'flex max-w-full flex-wrap items-center gap-1.5 select-none',
                        compact ? 'mt-1.5' : 'mt-2'
                      )}
                      onClick={(event) => event.stopPropagation()}
                    >
                      {overdueDays > 0 && (
                        <InlineDatePopover
                          value={task.due_date}
                          timeValue={task.due_time}
                          showTime
                          repeatLabel={repeatLabel || undefined}
                          onOpenRepeat={() => setRepeatPopoverOpen(true)}
                          onSelectDate={handleInlineDateTime}
                          trigger={
                            <button
                              type="button"
                              title="تغییر تاریخ"
                              className="inline-flex cursor-pointer items-center gap-1 rounded-md bg-rose-500/12 px-1.5 py-0.5 text-[10.5px] font-medium text-rose-600 transition-colors hover:bg-rose-500/20 dark:text-rose-400"
                            >
                              <RiTimeLine className="size-3 shrink-0" />
                              <span>{toPersianDigits(overdueDays)} روز تأخیر</span>
                            </button>
                          }
                        />
                      )}

                      {task.deadline_date && (() => {
                        const deadlinePast = !isDone && task.deadline_date < todayKey;
                        const deadlineLabel = formatTaskDateDisplay(task.deadline_date, todayKey, false);
                        return (
                          <InlineDatePopover
                            value={task.deadline_date}
                            label="مهلت نهایی"
                            onSelectDate={(d) => void handleSetDeadline(d || undefined)}
                            trigger={
                              <button
                                type="button"
                                title="مهلت نهایی (کلیک برای تغییر)"
                                className={cn(
                                  'inline-flex cursor-pointer items-center gap-1 rounded-md px-1.5 py-0.5 text-[10.5px] font-medium transition-colors',
                                  deadlinePast
                                    ? 'bg-destructive/15 text-destructive hover:bg-destructive/22'
                                    : 'bg-amber-500/12 text-amber-700 hover:bg-amber-500/20 dark:text-amber-400'
                                )}
                              >
                                <RiFlagFill className="size-3 shrink-0" />
                                <span>مهلت: {deadlineLabel || task.deadline_date}</span>
                              </button>
                            }
                          />
                        );
                      })()}

                      {dateDisplay && (
                        <InlineDatePopover
                          value={task.due_date}
                          timeValue={task.due_time}
                          showTime
                          repeatLabel={repeatLabel || undefined}
                          onOpenRepeat={() => setRepeatPopoverOpen(true)}
                          onSelectDate={handleInlineDateTime}
                          trigger={
                            <button
                              type="button"
                              title="تغییر تاریخ"
                              className={cn(
                                'inline-flex cursor-pointer items-center gap-1 rounded-md px-1.5 py-0.5 text-[10.5px] font-medium transition-colors',
                                overdueDays > 0
                                  ? 'bg-rose-500/8 text-rose-600/90 hover:bg-rose-500/16 dark:text-rose-400/90'
                                  : 'bg-secondary/75 text-muted-foreground hover:bg-secondary hover:text-foreground'
                              )}
                            >
                              <RiCalendarLine className="size-3 shrink-0 opacity-75" />
                              <span>{dateDisplay}</span>
                            </button>
                          }
                        />
                      )}

                      {/* Controlled RepeatHabitPopover anchor when opened from Date dropdown on non-recurring tasks */}
                      {!repeatLabel && (
                        <RepeatHabitPopover
                          task={task}
                          open={repeatPopoverOpen}
                          onOpenChange={setRepeatPopoverOpen}
                          onSave={handleSaveRepeatHabit}
                          trigger={<span className="sr-only" />}
                        />
                      )}

                      {isRecurring && recurringTime && (
                        <span className="inline-flex items-center gap-1 rounded-md bg-secondary/75 px-1.5 py-0.5 text-[10.5px] font-medium text-muted-foreground">
                          <RiTimeLine className="size-3 shrink-0 opacity-75" />
                          <span>{recurringTime}</span>
                        </span>
                      )}

                      {durationLabel && !dateDisplay?.includes('–') && (
                        <span className="inline-flex items-center gap-1 rounded-md bg-secondary/75 px-1.5 py-0.5 text-[10.5px] font-medium text-muted-foreground">
                          <RiTimerLine className="size-3 shrink-0 opacity-75" />
                          <span>{durationLabel}</span>
                        </span>
                      )}

                      {isInProgress && (
                        <span className="inline-flex items-center gap-1 rounded-md bg-sky-500/12 px-1.5 py-0.5 text-[10.5px] font-medium text-sky-600 dark:text-sky-400">
                          <span className="size-1.5 rounded-full bg-sky-500 animate-pulse" />
                          <span>در حال انجام</span>
                        </span>
                      )}

                      {isWaiting && (
                        <span
                          title={task.waiting_until ? `در انتظار تا ${task.waiting_until}` : 'در انتظار'}
                          className={cn(
                            'inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10.5px] font-medium',
                            waitingFollowUpDue
                              ? 'bg-amber-500/20 text-amber-700 dark:text-amber-300'
                              : 'bg-amber-500/12 text-amber-600 dark:text-amber-400'
                          )}
                        >
                          <span>⏳</span>
                          <span>{waitingFollowUpDue ? 'پیگیری امروز' : 'در انتظار'}</span>
                        </span>
                      )}

                      {task.tracked_minutes && task.tracked_minutes > 0 ? (
                        <span className="inline-flex items-center gap-1 rounded-md bg-emerald-500/10 px-1.5 py-0.5 text-[10.5px] font-medium tabular-nums text-emerald-600 dark:text-emerald-400">
                          <RiTimerLine className="size-3 shrink-0" />
                          <span>{toPersianDigits(task.tracked_minutes)}د</span>
                        </span>
                      ) : null}

                      {repeatLabel && (
                        <RepeatHabitPopover
                          task={task}
                          open={repeatPopoverOpen}
                          onOpenChange={setRepeatPopoverOpen}
                          onSave={handleSaveRepeatHabit}
                          trigger={
                            <button
                              type="button"
                              title="ویرایش تکرار و عادت"
                              className="inline-flex cursor-pointer items-center gap-1 rounded-md bg-secondary/75 px-1.5 py-0.5 text-[10.5px] font-medium text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
                            >
                              <RiRepeatLine className="size-3 shrink-0 opacity-75" />
                              <span>{repeatLabel}</span>
                            </button>
                          }
                        />
                      )}

                      {habitStats && habitStats.currentStreak > 0 && (
                        <RepeatHabitPopover
                          task={task}
                          onSave={handleSaveRepeatHabit}
                          trigger={
                            <button
                              type="button"
                              title={`زنجیره تداوم: ${toPersianDigits(habitStats.currentStreak)} روز (بیشترین: ${toPersianDigits(habitStats.bestStreak)}) — کلیک برای تنظیم`}
                              className="inline-flex cursor-pointer items-center gap-0.5 rounded-md bg-orange-500/10 px-1.5 py-0.5 text-[10.5px] font-semibold tabular-nums text-orange-600 transition-colors hover:bg-orange-500/20 dark:text-orange-400"
                            >
                              <RiFireLine className="size-3 shrink-0" />
                              <span>{toPersianDigits(habitStats.currentStreak)}</span>
                            </button>
                          }
                        />
                      )}

                      {habitStats && habitStats.scheduledCount30d > 0 && (
                        <span
                          title={`میزان انجام در ۳۰ روز اخیر: ${toPersianDigits(habitStats.doneCount30d)} از ${toPersianDigits(habitStats.scheduledCount30d)}`}
                          className="inline-flex items-center gap-1 rounded-md bg-secondary/75 px-1.5 py-0.5 text-[10.5px] font-medium tabular-nums text-muted-foreground"
                        >
                          <span>{toPersianDigits(habitStats.completionRate30d)}٪</span>
                        </span>
                      )}

                      {!showSubtasks && totalSubtasks > 0 && (
                        <span className="inline-flex items-center gap-1 rounded-md bg-secondary/75 px-1.5 py-0.5 text-[10.5px] font-medium tabular-nums text-muted-foreground">
                          <RiCheckLine className="size-3 shrink-0 opacity-75" />
                          <span>
                            {toPersianDigits(doneSubtasks)}/{toPersianDigits(totalSubtasks)}
                          </span>
                        </span>
                      )}

                      {resolvedBoxLabel && (
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <button
                              type="button"
                              title="تغییر باکس"
                              className="inline-flex max-w-[130px] cursor-pointer items-center gap-1 rounded-md bg-secondary/75 px-1.5 py-0.5 text-[10.5px] font-medium text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
                            >
                              <RiFolderLine className="size-3 shrink-0 opacity-75" />
                              <span className="truncate">{resolvedBoxLabel}</span>
                            </button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="start" sideOffset={6} className="max-h-60 w-48 overflow-y-auto" dir="rtl">
                            <DropdownMenuLabel className="text-[10.5px] text-muted-foreground">انتقال به باکس</DropdownMenuLabel>
                            <DropdownMenuItem onSelect={() => void handleSetBox(null)}>
                              <RiInboxLine className="size-4 text-muted-foreground" />
                              <span>اینباکس (بدون باکس)</span>
                              {!task.box_id && <RiCheckLine className="ms-auto size-3.5 text-primary" />}
                            </DropdownMenuItem>
                            {notebookBoxes.length > 0 && <DropdownMenuSeparator />}
                            {notebookBoxes.map((b) => (
                              <DropdownMenuItem key={b.id} onSelect={() => void handleSetBox(b.id)}>
                                <RiFolderLine className="size-4 text-muted-foreground" />
                                <span className="truncate">{b.title}</span>
                                {task.box_id === b.id && <RiCheckLine className="ms-auto size-3.5 text-primary" />}
                              </DropdownMenuItem>
                            ))}
                          </DropdownMenuContent>
                        </DropdownMenu>
                      )}

                      {visibleTaskTags.map((tag) => (
                        <DropdownMenu key={tag.id}>
                          <DropdownMenuTrigger asChild>
                            <span className="inline-flex cursor-pointer">
                              <TagChip tag={tag} active />
                            </span>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="start" sideOffset={6} className="max-h-60 w-48 overflow-y-auto" dir="rtl">
                            <DropdownMenuLabel className="text-[10.5px] text-muted-foreground">برچسب‌ها</DropdownMenuLabel>
                            {allTagsList.map((t) => {
                              const hasTag = (task.tag_ids || []).includes(t.id);
                              return (
                                <DropdownMenuItem key={t.id} onSelect={() => void handleToggleTag(t.id)}>
                                  <RiPriceTag3Line className="size-3.5 text-muted-foreground" />
                                  <span className="truncate">#{t.name}</span>
                                  {hasTag && <RiCheckLine className="ms-auto size-3.5 text-primary" />}
                                </DropdownMenuItem>
                              );
                            })}
                            <DropdownMenuSeparator />
                            <DropdownMenuItem onSelect={() => openTagPage(tag.id)}>
                              <span className="text-muted-foreground">مشاهده صفحه #{tag.name}</span>
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      ))}

                      {hiddenTaskTagCount > 0 && (
                        <span className="rounded-md bg-secondary/75 px-1.5 py-0.5 text-[10.5px] font-medium text-muted-foreground">
                          +{toPersianDigits(hiddenTaskTagCount)}
                        </span>
                      )}

                      {linkedNote && !hideNoteLink && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            openNote(linkedNote);
                          }}
                          title={`یادداشت: ${linkedNote.title?.trim() || 'بدون عنوان'}`}
                          className="inline-flex max-w-[160px] cursor-pointer items-center gap-1 rounded-md bg-secondary/75 px-1.5 py-0.5 text-[10.5px] font-medium text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
                        >
                          <RiStickyNoteLine className="size-3 shrink-0 opacity-75" />
                          <span className="truncate">{linkedNote.title?.trim() || 'بدون عنوان'}</span>
                        </button>
                      )}
                    </div>
                  );
                })()}
              </div>

              {/* 2. LEFT SIDE in RTL (reading end): subtle rounded-square multi-select & optional illustration */}
              <div className="flex shrink-0 items-start gap-1.5">
                {Boolean((task as any).image_url || (task as any).icon) && (
                  <div className="size-10 flex items-center justify-center self-center select-none pointer-events-none">
                    <img
                      src={(task as any).image_url || (task as any).icon}
                      alt=""
                      className="size-9 object-contain"
                    />
                  </div>
                )}

                {selectable && onToggleSelect && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onToggleSelect(task.id, e.shiftKey);
                    }}
                    aria-label={selected ? 'لغو انتخاب کار' : 'انتخاب کار'}
                    aria-pressed={selected}
                    className={cn(
                      'mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-[4.5px] border transition-all cursor-pointer',
                      selected
                        ? 'border-primary bg-primary text-primary-foreground opacity-100'
                        : selectionMode
                        ? 'border-muted-foreground/35 bg-background/70 opacity-85 hover:border-primary hover:opacity-100'
                        : 'border-muted-foreground/30 bg-background/60 opacity-0 group-hover:opacity-75 hover:border-primary hover:!opacity-100'
                    )}
                  >
                    {selected && <RiCheckLine className="size-3 stroke-[2.75]" />}
                  </button>
                )}
              </div>
            </div>
          </div>
        </ContextMenuTrigger>

        {/* Right Click Context Menu matching reference project */}
        {!isMobile && (
          <ContextMenuContent
            className="w-[15.5rem] p-1.5 !z-[var(--z-popover)]"
            dir="rtl"
            onClick={(e) => e.stopPropagation()}
          >
          <ContextMenuItem
            className="gap-2 cursor-pointer"
            onClick={() => {
              setContextMenuOpen(false);
              openTaskEditor();
            }}
          >
            <RiEditLine className="size-4 text-muted-foreground" />
            <span>ویرایش</span>
          </ContextMenuItem>

          {!isDone && (
            <ContextMenuItem
              className="gap-2 cursor-pointer"
              onClick={() => {
                setContextMenuOpen(false);
                requestFocusTask({
                  id: task.id,
                  title: task.title,
                  minutes: task.duration_minutes,
                });
              }}
            >
              <RiTimerLine className="size-4 text-muted-foreground" />
              <span>شروع تمرکز</span>
            </ContextMenuItem>
          )}

          <ContextMenuItem
            className="gap-2 cursor-pointer"
            onClick={() => {
              setContextMenuOpen(false);
              handleTogglePin();
            }}
          >
            {isPinned ? (
              <>
                <RiPushpin2Line className="size-4 text-primary" />
                <span>برداشتن سنجاق</span>
              </>
            ) : (
              <>
                <RiPushpin2Fill className="size-4 text-muted-foreground" />
                <span>سنجاق کردن</span>
              </>
            )}
          </ContextMenuItem>

          {onMigrate && (!task.due_date || task.due_date >= todayKey) && (
            <ContextMenuItem
              className="gap-2 cursor-pointer"
              onClick={() => {
                setContextMenuOpen(false);
                onMigrate(task.id);
              }}
            >
              <RiCalendarEventLine className="size-4 text-muted-foreground" />
              <span>انتقال به فردا</span>
            </ContextMenuItem>
          )}

          {/* Date quick selection row */}
          <div
            className="px-1"
            onPointerDown={(e) => e.preventDefault()}
            onPointerUp={(e) => e.preventDefault()}
          >
            <MenuSectionLabel>تاریخ</MenuSectionLabel>
            <div className="flex items-center justify-between gap-0.5 px-0.5 pb-1">
              {/* امروز */}
              <button
                type="button"
                title="امروز"
                onClick={() => {
                  handleQuickDate(todayKey);
                  setContextMenuOpen(false);
                }}
                className={cn(
                  'flex size-8 items-center justify-center rounded-lg transition-colors hover:bg-accent hover:text-accent-foreground text-muted-foreground cursor-pointer',
                  task.due_date === todayKey && 'bg-transparent text-foreground ring-1 ring-foreground/25'
                )}
              >
                <RiSunLine className="size-4" />
              </button>

              {/* فردا */}
              <button
                type="button"
                title="فردا"
                onClick={() => {
                  handleQuickDate(tomorrowKey);
                  setContextMenuOpen(false);
                }}
                className={cn(
                  'flex size-8 items-center justify-center rounded-lg transition-colors hover:bg-accent hover:text-accent-foreground text-muted-foreground cursor-pointer',
                  task.due_date === tomorrowKey && 'bg-transparent text-foreground ring-1 ring-foreground/25'
                )}
              >
                <RiCloudyLine className="size-4" />
              </button>

              {/* هفته بعد */}
              <button
                type="button"
                title="هفته بعد"
                onClick={() => {
                  handleQuickDate(nextWeekKey);
                  setContextMenuOpen(false);
                }}
                className={cn(
                  'flex size-8 items-center justify-center rounded-lg transition-colors hover:bg-accent hover:text-accent-foreground text-muted-foreground cursor-pointer',
                  task.due_date === nextWeekKey && 'bg-transparent text-foreground ring-1 ring-foreground/25'
                )}
              >
                <RiCalendarLine className="size-4" />
              </button>

              {/* آخر هفته */}
              <button
                type="button"
                title="آخر هفته"
                onClick={() => {
                  handleQuickDate(weekendKey);
                  setContextMenuOpen(false);
                }}
                className={cn(
                  'flex size-8 items-center justify-center rounded-lg transition-colors hover:bg-accent hover:text-accent-foreground text-muted-foreground cursor-pointer',
                  task.due_date === weekendKey && 'bg-transparent text-foreground ring-1 ring-foreground/25'
                )}
              >
                <RiUmbrellaLine className="size-4" />
              </button>

              {/* بدون تاریخ */}
              <button
                type="button"
                title="بدون تاریخ"
                onClick={() => {
                  handleQuickDate(null);
                  setContextMenuOpen(false);
                }}
                className={cn(
                  'flex size-8 items-center justify-center rounded-lg transition-colors hover:bg-accent hover:text-accent-foreground text-muted-foreground cursor-pointer',
                  !task.due_date && 'bg-transparent text-foreground ring-1 ring-foreground/25'
                )}
              >
                <RiForbid2Line className="size-4" />
              </button>

              {/* تقویم بازشونده */}
              <button
                type="button"
                title="تقویم"
                onClick={() => {
                  setContextMenuOpen(false);
                  setDatePickerOpen(true);
                }}
                className="flex size-8 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground cursor-pointer"
              >
                <RiMoreLine className="size-4" />
              </button>
            </div>
          </div>

          {/* Priority selection row */}
          <div
            className="px-1"
            onPointerDown={(e) => e.preventDefault()}
            onPointerUp={(e) => e.preventDefault()}
          >
            <MenuSectionLabel>اولویت</MenuSectionLabel>
            <div className="flex items-center justify-between gap-0.5 px-0.5 pb-1">
              {/* اولویت زیاد / فوری (P3) */}
              <button
                type="button"
                title="زیاد / فوری"
                onClick={() => {
                  handleSetPriority(3);
                  setContextMenuOpen(false);
                }}
                className={cn(
                  'flex size-8 items-center justify-center rounded-lg transition-colors hover:bg-accent hover:text-accent-foreground text-muted-foreground cursor-pointer',
                  task.priority === 3 && 'bg-transparent text-foreground ring-1 ring-foreground/25'
                )}
              >
                <RiFlagFill className="size-4 text-destructive" />
              </button>

              {/* اولویت متوسط (P2) */}
              <button
                type="button"
                title="متوسط"
                onClick={() => {
                  handleSetPriority(2);
                  setContextMenuOpen(false);
                }}
                className={cn(
                  'flex size-8 items-center justify-center rounded-lg transition-colors hover:bg-accent hover:text-accent-foreground text-muted-foreground cursor-pointer',
                  task.priority === 2 && 'bg-transparent text-foreground ring-1 ring-foreground/25'
                )}
              >
                <RiFlagFill className="size-4 text-amber-500" />
              </button>

              {/* اولویت کم (P1) */}
              <button
                type="button"
                title="کم"
                onClick={() => {
                  handleSetPriority(1);
                  setContextMenuOpen(false);
                }}
                className={cn(
                  'flex size-8 items-center justify-center rounded-lg transition-colors hover:bg-accent hover:text-accent-foreground text-muted-foreground cursor-pointer',
                  task.priority === 1 && 'bg-transparent text-foreground ring-1 ring-foreground/25'
                )}
              >
                <RiFlagLine className="size-4 text-blue-500" />
              </button>

              {/* بدون اولویت */}
              <button
                type="button"
                title="بدون اولویت"
                onClick={() => {
                  handleSetPriority(undefined);
                  setContextMenuOpen(false);
                }}
                className={cn(
                  'flex size-8 items-center justify-center rounded-lg transition-colors hover:bg-accent hover:text-accent-foreground text-muted-foreground cursor-pointer',
                  !task.priority && 'bg-transparent text-foreground ring-1 ring-foreground/25'
                )}
              >
                <RiForbid2Line className="size-4" />
              </button>
            </div>
          </div>

          <ContextMenuSeparator />

          {/* Time of Day Section */}
          <div className="px-2 py-1.5">
            <MenuSectionLabel>بخش روز</MenuSectionLabel>
            <div className="flex items-center gap-1 mt-1 justify-between">
              {[
                { id: 'anytime' as const, label: 'هر زمان', icon: Clock01Icon },
                { id: 'morning' as const, label: 'صبح', icon: MorningSunriseIcon },
                { id: 'day' as const, label: 'ظهر', icon: Sun01Icon },
                { id: 'evening' as const, label: 'عصر و شب', icon: EveningMoonIcon },
              ].map((item) => {
                const isSelected = (task.time_of_day || 'anytime') === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    title={item.label}
                    onClick={() => {
                      handleSetTimeOfDay(item.id);
                      setContextMenuOpen(false);
                    }}
                    className={cn(
                      'flex size-8 items-center justify-center rounded-lg transition-colors hover:bg-accent hover:text-accent-foreground text-muted-foreground cursor-pointer',
                      isSelected && 'bg-transparent text-foreground ring-1 ring-foreground/25'
                    )}
                  >
                    <HugeiconsIcon icon={item.icon} size={16} />
                  </button>
                );
              })}
            </div>
          </div>

          <ContextMenuSeparator />

          {/* Duplicate */}
          <ContextMenuItem
            className="gap-2 cursor-pointer"
            onClick={() => {
              setContextMenuOpen(false);
              handleDuplicate();
            }}
          >
            <RiFileCopyLine className="size-4 text-muted-foreground" />
            <span>تکثیر کردن</span>
          </ContextMenuItem>

          <ContextMenuSeparator />

          {/* Archive */}
          <ContextMenuItem
            className="gap-2 cursor-pointer"
            onClick={() => {
              setContextMenuOpen(false);
              void handleArchive();
            }}
          >
            <RiArchiveLine className="size-4 text-muted-foreground" />
            <span>بایگانی</span>
          </ContextMenuItem>

          {/* Delete */}
          <ContextMenuItem
            variant="destructive"
            className="gap-2 cursor-pointer"
            onClick={() => {
              setContextMenuOpen(false);
              handleSoftDelete();
            }}
          >
            <RiDeleteBinLine className="size-4 text-destructive" />
            <span>حذف</span>
          </ContextMenuItem>
        </ContextMenuContent>
        )}
      </ContextMenu>

      {/* Edit Modal */}
      {editModalOpen && (
        <TaskEditModal
          task={task}
          isOpen={editModalOpen}
          onClose={() => setEditModalOpen(false)}
          onSaved={onStatusChanged}
        />
      )}

      {/* Date Picker if chosen from context menu (Full-width bottom sheet) */}
      {datePickerOpen && (
        <JalaliDatePicker
          value={task.due_date}
          timeValue={task.due_time}
          durationMinutes={task.duration_minutes}
          repeatValue={task.recurrence_rule}
          recurrenceStartDate={task.recurrence_start_date || task.due_date}
          recurrenceEndDate={task.recurrence_end_date}
          onChange={(d) => {
            handleQuickDate(d);
            setDatePickerOpen(false);
          }}
          onDateTimeChange={async (res) => {
            await taskRepo.update(task.id, {
              due_date: res.dateKey || undefined,
              due_time: res.time || undefined,
              duration_minutes: res.durationMinutes || undefined,
              recurrence_rule: res.repeat || undefined,
              recurrence_start_date: res.recurrenceStartDate || undefined,
              recurrence_end_date: res.recurrenceEndDate !== undefined ? res.recurrenceEndDate : undefined,
            });
            onStatusChanged?.();
            setDatePickerOpen(false);
          }}
          onClose={() => setDatePickerOpen(false)}
        />
      )}

      {/* Recurring Delete Sheet */}
      <RecurringDeleteSheet
        isOpen={recurringDeleteOpen}
        taskTitle={task.title}
        onDeleteSingle={handleDeleteSingleOccurrence}
        onDeleteAll={handleDeleteAllOccurrences}
        onClose={() => setRecurringDeleteOpen(false)}
      />

      {/* Normal Task Delete Confirm Sheet */}
      <DeleteConfirmSheet
        isOpen={deleteConfirmOpen}
        title="حذف کار"
        itemTitle={task.title}
        description="آیا از حذف این کار اطمینان داری؟ این عملیات قابل بازگشت نیست."
        confirmLabel="حذف کار"
        onConfirm={handleConfirmNormalDelete}
        onClose={() => setDeleteConfirmOpen(false)}
      />

      {/* Mobile actions sheet: long-press has no context menu, so this is the way in. */}
      {isMobile && mobileActionsOpen && (
        <div
          dir="rtl"
          className="fixed inset-0 z-[var(--z-modal-base)] flex items-end justify-center bg-black/35"
          onClick={() => setMobileActionsOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="کارهای بیشتر"
            onClick={(event) => event.stopPropagation()}
            className="w-full max-w-md rounded-t-2xl border-t border-border bg-background p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))]"
          >
            <p className="mb-2 truncate px-2 text-[12.5px] font-semibold text-foreground">
              {stripMarkdownForPreview(task.title)}
            </p>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setMobileActionsOpen(false);
                  if (onOpen) onOpen(task);
                  else setEditModalOpen(true);
                }}
                className="rounded-xl bg-secondary/70 px-3 py-2.5 text-[12.5px] font-medium text-foreground transition-colors active:scale-[0.99]"
              >
                ویرایش
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileActionsOpen(false);
                  void handleToggle();
                }}
                className="rounded-xl bg-secondary/70 px-3 py-2.5 text-[12.5px] font-medium text-foreground transition-colors active:scale-[0.99]"
              >
                {isDone ? 'بازگردانی' : 'انجام شد'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileActionsOpen(false);
                  void handleQuickDate(tomorrowKey);
                }}
                className="rounded-xl bg-secondary/70 px-3 py-2.5 text-[12.5px] font-medium text-foreground transition-colors active:scale-[0.99]"
              >
                انتقال به فردا
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileActionsOpen(false);
                  void handleDuplicate();
                }}
                className="rounded-xl bg-secondary/70 px-3 py-2.5 text-[12.5px] font-medium text-foreground transition-colors active:scale-[0.99]"
              >
                تکثیر
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileActionsOpen(false);
                  void handleSoftDelete();
                }}
                className="col-span-2 rounded-xl bg-rose-500/10 px-3 py-2.5 text-[12.5px] font-medium text-rose-600 dark:text-rose-400 transition-colors active:scale-[0.99]"
              >
                حذف
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
});
