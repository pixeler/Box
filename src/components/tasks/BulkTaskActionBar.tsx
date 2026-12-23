import React, { useState } from 'react';
import type { Box, Tag, Task } from '@/types/models';
import { taskRepo } from '@/repositories';
import { addJalaliDays, getTodayJalaliKey, toPersianDigits } from '@/lib/jalali';
import { toast } from '@/lib/toast';
import { JalaliDatePicker } from '@/components/calendar/LazyJalaliDatePicker';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  RiArchiveLine,
  RiCalendarEventLine,
  RiCalendarLine,
  RiCheckboxCircleLine,
  RiCloseLine,
  RiCloudyLine,
  RiDeleteBinLine,
  RiFlagFill,
  RiFlagLine,
  RiFolderLine,
  RiForbid2Line,
  RiInboxLine,
  RiIndeterminateCircleFill,
  RiPriceTag3Line,
  RiSunLine,
} from '@remixicon/react';

interface BulkTaskActionBarProps {
  selectedTasks: Task[];
  boxes: Box[];
  tags: Tag[];
  onDeselectAll: () => void;
  onDone: () => void;
  onMutated: () => void | Promise<void>;
}

/**
 * Woday-inspired floating bottom bulk-action bar shown when >= 1 task is selected.
 * Supports Complete, Date, Priority, Move to Box, Add Tag, and Delete in one pass.
 */
export const BulkTaskActionBar: React.FC<BulkTaskActionBarProps> = ({
  selectedTasks,
  boxes,
  tags,
  onDeselectAll,
  onDone,
  onMutated,
}) => {
  const [busy, setBusy] = useState(false);
  const [datePickerOpen, setDatePickerOpen] = useState(false);
  const todayKey = getTodayJalaliKey();
  const tomorrowKey = addJalaliDays(todayKey, 1);
  const nextWeekKey = addJalaliDays(todayKey, 7);

  if (selectedTasks.length === 0) return null;

  const count = selectedTasks.length;

  const runBulk = async (action: () => Promise<void>, successMessage: string) => {
    if (busy) return;
    setBusy(true);
    try {
      await action();
      await onMutated();
      onDeselectAll();
      toast.show(successMessage);
    } catch (error) {
      console.error('Bulk task action failed:', error);
      toast.error('انجام عملیات گروهی ناموفق بود');
    } finally {
      setBusy(false);
    }
  };

  const handleBulkComplete = () =>
    runBulk(
      async () => {
        await Promise.all(
          selectedTasks.map((t) =>
            t.status === 'done' ? Promise.resolve() : taskRepo.toggleDone(t.id, todayKey)
          )
        );
      },
      `${toPersianDigits(count)} کار تکمیل شد`
    );

  const handleBulkDate = (targetDate: string | null) =>
    runBulk(
      async () => {
        await Promise.all(
          selectedTasks.map((t) =>
            targetDate
              ? taskRepo.migrate(t.id, targetDate)
              : taskRepo.update(t.id, { due_date: undefined })
          )
        );
      },
      targetDate
        ? `تاریخ ${toPersianDigits(count)} کار به‌روز شد`
        : `تاریخ ${toPersianDigits(count)} کار حذف شد`
    );

  const handleBulkPriority = (priority: 1 | 2 | 3 | undefined) =>
    runBulk(
      async () => {
        await Promise.all(selectedTasks.map((t) => taskRepo.update(t.id, { priority })));
      },
      `اولویت ${toPersianDigits(count)} کار تغییر کرد`
    );

  const handleBulkMoveBox = (boxId: string | null) =>
    runBulk(
      async () => {
        await Promise.all(selectedTasks.map((t) => taskRepo.update(t.id, { box_id: boxId })));
      },
      `${toPersianDigits(count)} کار منتقل شد`
    );

  const handleBulkAddTag = (tagId: string) =>
    runBulk(
      async () => {
        await Promise.all(
          selectedTasks.map((t) => {
            const current = t.tag_ids || [];
            if (current.includes(tagId)) return Promise.resolve();
            return taskRepo.update(t.id, { tag_ids: [...current, tagId] });
          })
        );
      },
      `برچسب به ${toPersianDigits(count)} کار اضافه شد`
    );

  const handleBulkArchive = () =>
    runBulk(
      async () => {
        const now = new Date().toISOString();
        await Promise.all(
          selectedTasks.map((t) =>
            taskRepo.update(t.id, { archived: true, archived_at: now })
          )
        );
      },
      `${toPersianDigits(count)} کار بایگانی شد`
    );

  const handleBulkDelete = () =>
    runBulk(
      async () => {
        await Promise.all(selectedTasks.map((t) => taskRepo.softDelete(t.id)));
      },
      `${toPersianDigits(count)} کار حذف شد`
    );

  const actionBtnClass =
    'inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-[12px] font-medium text-foreground/85 transition-colors hover:bg-secondary hover:text-foreground disabled:opacity-50 cursor-pointer shrink-0';

  return (
    <>
      <div
        dir="rtl"
        role="toolbar"
        aria-label="عملیات گروهی کارها"
        className="pointer-events-none fixed inset-x-0 bottom-5 z-50 flex justify-center px-4"
      >
        <div className="pointer-events-auto flex max-w-full items-center gap-1.5 overflow-x-auto rounded-2xl border border-border/80 bg-card/95 px-3 py-2 shadow-2xl backdrop-blur-md dark:border-white/15">
          {/* Selected counter + Deselect all */}
          <div className="flex shrink-0 items-center gap-2 border-e border-border/60 pe-3">
            <RiIndeterminateCircleFill className="size-4.5 shrink-0 text-primary" />
            <span className="text-[12.5px] font-semibold tabular-nums text-foreground">
              {toPersianDigits(count)} انتخاب‌شده
            </span>
            <button
              type="button"
              onClick={onDeselectAll}
              disabled={busy}
              className="rounded-md px-1.5 py-0.5 text-[11.5px] font-medium text-primary transition-colors hover:bg-primary/10 cursor-pointer"
            >
              لغو انتخاب
            </button>
          </div>

          {/* Complete */}
          <button
            type="button"
            onClick={() => void handleBulkComplete()}
            disabled={busy}
            className={actionBtnClass}
          >
            <RiCheckboxCircleLine className="size-4 text-muted-foreground" />
            <span>تکمیل</span>
          </button>

          {/* Date */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button type="button" disabled={busy} className={actionBtnClass}>
                <RiCalendarLine className="size-4 text-muted-foreground" />
                <span>تاریخ</span>
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="center" side="top" sideOffset={8} className="w-44">
              <DropdownMenuItem onSelect={() => void handleBulkDate(todayKey)}>
                <RiSunLine className="size-4 text-amber-500" />
                <span>امروز</span>
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => void handleBulkDate(tomorrowKey)}>
                <RiCloudyLine className="size-4 text-sky-500" />
                <span>فردا</span>
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => void handleBulkDate(nextWeekKey)}>
                <RiCalendarLine className="size-4 text-violet-500" />
                <span>هفته بعد</span>
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => void handleBulkDate(null)}>
                <RiForbid2Line className="size-4 text-muted-foreground" />
                <span>بدون تاریخ</span>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={() => setDatePickerOpen(true)}>
                <RiCalendarEventLine className="size-4 text-muted-foreground" />
                <span>انتخاب از تقویم…</span>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>

          {/* Priority */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button type="button" disabled={busy} className={actionBtnClass}>
                <RiFlagLine className="size-4 text-muted-foreground" />
                <span>اولویت</span>
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="center" side="top" sideOffset={8} className="w-40">
              <DropdownMenuItem onSelect={() => void handleBulkPriority(3)}>
                <RiFlagFill className="size-4 text-destructive" />
                <span>فوری</span>
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => void handleBulkPriority(2)}>
                <RiFlagFill className="size-4 text-amber-500" />
                <span>متوسط</span>
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => void handleBulkPriority(1)}>
                <RiFlagFill className="size-4 text-blue-500" />
                <span>کم</span>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={() => void handleBulkPriority(undefined)}>
                <RiFlagLine className="size-4 text-muted-foreground" />
                <span>بدون اولویت</span>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>

          {/* Move to Box */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button type="button" disabled={busy} className={actionBtnClass}>
                <RiFolderLine className="size-4 text-muted-foreground" />
                <span>انتقال</span>
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="center" side="top" sideOffset={8} className="max-h-60 w-48 overflow-y-auto">
              <DropdownMenuLabel className="text-[10.5px] text-muted-foreground">انتقال به باکس</DropdownMenuLabel>
              <DropdownMenuItem onSelect={() => void handleBulkMoveBox(null)}>
                <RiInboxLine className="size-4 text-muted-foreground" />
                <span>اینباکس (بدون باکس)</span>
              </DropdownMenuItem>
              {boxes.length > 0 && <DropdownMenuSeparator />}
              {boxes.map((box) => (
                <DropdownMenuItem key={box.id} onSelect={() => void handleBulkMoveBox(box.id)}>
                  <RiFolderLine className="size-4 text-muted-foreground" />
                  <span className="truncate">{box.title}</span>
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>

          {/* Tags */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button type="button" disabled={busy} className={actionBtnClass}>
                <RiPriceTag3Line className="size-4 text-muted-foreground" />
                <span>برچسب</span>
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="center" side="top" sideOffset={8} className="max-h-60 w-48 overflow-y-auto">
              <DropdownMenuLabel className="text-[10.5px] text-muted-foreground">افزودن برچسب</DropdownMenuLabel>
              {tags.length === 0 ? (
                <div className="px-2 py-2 text-[11.5px] text-muted-foreground">برچسبی وجود ندارد</div>
              ) : (
                tags.map((tag) => (
                  <DropdownMenuItem key={tag.id} onSelect={() => void handleBulkAddTag(tag.id)}>
                    <RiPriceTag3Line className="size-3.5 text-muted-foreground" />
                    <span className="truncate">#{tag.name}</span>
                  </DropdownMenuItem>
                ))
              )}
            </DropdownMenuContent>
          </DropdownMenu>

          {/* Archive */}
          <button
            type="button"
            onClick={() => void handleBulkArchive()}
            disabled={busy}
            className={actionBtnClass}
          >
            <RiArchiveLine className="size-4 text-muted-foreground" />
            <span>بایگانی</span>
          </button>

          {/* Delete */}
          <button
            type="button"
            onClick={() => void handleBulkDelete()}
            disabled={busy}
            className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-[12px] font-medium text-destructive transition-colors hover:bg-destructive/10 disabled:opacity-50 cursor-pointer"
          >
            <RiDeleteBinLine className="size-4" />
            <span>حذف</span>
          </button>

          {/* Done & Close */}
          <div className="ms-1 flex shrink-0 items-center gap-1 border-s border-border/60 ps-2">
            <button
              type="button"
              onClick={onDone}
              disabled={busy}
              className="flex h-8 items-center justify-center rounded-xl bg-primary px-3.5 text-[12px] font-semibold text-primary-foreground transition-opacity hover:opacity-90 cursor-pointer"
            >
              انجام شد
            </button>
            <button
              type="button"
              onClick={onDone}
              aria-label="خروج از حالت انتخاب"
              className="flex size-8 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground cursor-pointer"
            >
              <RiCloseLine className="size-4" />
            </button>
          </div>
        </div>
      </div>

      {datePickerOpen && (
        <JalaliDatePicker
          value={todayKey}
          onChange={(d) => {
            setDatePickerOpen(false);
            void handleBulkDate(d);
          }}
          onClose={() => setDatePickerOpen(false)}
        />
      )}
    </>
  );
};
