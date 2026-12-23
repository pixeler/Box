import React, { useMemo, useState } from 'react';
import type { Task } from '@/types/models';
import {
  RiArchiveDrawerLine,
  RiBookOpenLine,
  RiEditLine,
  RiEqualizerLine,
  RiQuillPenLine,
} from '@remixicon/react';
import { useNotebook } from './NotebookContext';
import { JournalOnboardingDialog } from './JournalOnboardingDialog';
import {
  findJournalNote,
  findJournalRootFolderId,
  isJournalOnboarded,
  openOrCreateJournalNote,
  saveJournalPreferences,
} from '@/lib/journal';
import {
  applyJournalStyleTemplate,
  JOURNAL_TEMPLATE_ID,
  loadNoteTemplates,
  pickTemplateFor,
  type JournalStyleId,
} from '@/lib/noteTemplates';
import { getTodayJalaliKey } from '@/lib/jalali';
import { navigate } from '@/lib/router';
import { toast } from '@/lib/toast';
import { Tooltip } from '@/components/ui/tooltip';
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from '@/components/ui/context-menu';

interface JournalButtonProps {
  dateKey: string;
  tasks: Task[];
  overdueTasks: Task[];
}

/**
 * Smart daily journal entry point:
 * - One journal per day (opens existing entry instead of duplicating)
 * - First-time onboarding lets the user choose a calm writing style
 * - Right-click gives quick access to style settings, template editor & archive
 */
export const JournalButton: React.FC<JournalButtonProps> = ({
  dateKey,
  tasks,
  overdueTasks,
}) => {
  const {
    notes,
    boxes,
    setEditingNote,
    setNoteEditModalOpen,
    setNoteViewModeOverride,
    setEditingTemplate,
    setTemplateEditorOpen,
    loadData,
  } = useNotebook();

  const [busy, setBusy] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [dialogMode, setDialogMode] = useState<'onboarding' | 'settings'>('onboarding');

  const existingJournal = useMemo(
    () => findJournalNote(notes, boxes, dateKey),
    [notes, boxes, dateKey]
  );
  const journalRootId = useMemo(() => findJournalRootFolderId(boxes), [boxes]);
  const isToday = dateKey === getTodayJalaliKey();

  const openNoteFullscreen = (note: NonNullable<typeof existingJournal>) => {
    setEditingNote(note);
    setNoteViewModeOverride('fullscreen');
    setNoteEditModalOpen(true);
  };

  const openOrCreateForDate = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const { note, created } = await openOrCreateJournalNote({
        dateKey,
        tasks,
        overdueTasks,
      });
      await loadData();
      openNoteFullscreen(note);
      if (created) {
        toast.show(isToday ? 'روزنوشت امروز آماده شد' : 'روزنوشت این روز آماده شد');
      }
    } catch (err) {
      console.error('Failed to open or create journal note:', err);
      toast.error('باز کردن روزنوشت انجام نشد');
    } finally {
      setBusy(false);
    }
  };

  const handlePrimaryClick = () => {
    if (busy) return;
    if (existingJournal) {
      openNoteFullscreen(existingJournal);
      return;
    }
    if (!isJournalOnboarded()) {
      setDialogMode('onboarding');
      setDialogOpen(true);
      return;
    }
    void openOrCreateForDate();
  };

  const handleDialogComplete = async ({
    style,
    includeTasks,
  }: {
    style: JournalStyleId;
    includeTasks: boolean;
  }) => {
    saveJournalPreferences(style, includeTasks);
    await applyJournalStyleTemplate(style, includeTasks);
    setDialogOpen(false);

    if (dialogMode === 'onboarding') {
      await openOrCreateForDate();
    } else {
      toast.show('سبک روزنوشت ذخیره شد');
    }
  };

  const handleOpenTemplateEditor = async () => {
    try {
      const templates = await loadNoteTemplates();
      const tpl =
        pickTemplateFor(templates, { kind: 'journal' }) ??
        templates.find((item) => item.id === JOURNAL_TEMPLATE_ID) ??
        templates[0];
      if (tpl) {
        setEditingTemplate(tpl);
        setTemplateEditorOpen(true);
      }
    } catch (err) {
      console.error('Failed to open journal template editor:', err);
      toast.error('باز کردن تمپلیت انجام نشد');
    }
  };

  const handleOpenArchive = () => {
    if (!journalRootId) {
      toast.info('هنوز روزنوشتی ثبت نشده است');
      return;
    }
    navigate({ tab: 'notebook', folderId: journalRootId, noteId: null, section: null });
  };

  const buttonLabel = busy
    ? 'در حال آماده‌سازی…'
    : existingJournal
    ? 'روزنوشت'
    : 'افزودن روزنوشت';

  const tooltipText = existingJournal
    ? 'ادامهٔ روزنوشت این روز (کلیک راست برای تنظیمات)'
    : 'نوشتن روزنوشت این روز (کلیک راست برای تنظیمات)';

  return (
    <>
      <ContextMenu>
        <ContextMenuTrigger asChild>
          <Tooltip content={tooltipText} side="bottom">
            <button
              type="button"
              onClick={handlePrimaryClick}
              disabled={busy}
              className="flex h-8 shrink-0 items-center gap-1.5 rounded-full bg-secondary/70 px-3 text-[12px] font-medium text-foreground outline-none transition-colors hover:bg-secondary focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-wait disabled:opacity-60"
            >
              {existingJournal ? (
                <>
                  <RiBookOpenLine className="size-3.5 shrink-0 text-muted-foreground" />
                  <span>{buttonLabel}</span>
                  <span
                    className="size-1 shrink-0 rounded-full bg-muted-foreground/65"
                    aria-hidden="true"
                  />
                </>
              ) : (
                <>
                  <RiQuillPenLine className="size-3.5 shrink-0 text-muted-foreground" />
                  <span>{buttonLabel}</span>
                </>
              )}
            </button>
          </Tooltip>
        </ContextMenuTrigger>

        <ContextMenuContent style={{ zIndex: 700 }} className="w-52">
          <ContextMenuItem onSelect={handlePrimaryClick}>
            {existingJournal ? (
              <RiBookOpenLine className="size-3.5 shrink-0" />
            ) : (
              <RiQuillPenLine className="size-3.5 shrink-0" />
            )}
            <span>{existingJournal ? 'باز کردن روزنوشت' : 'ساخت روزنوشت این روز'}</span>
          </ContextMenuItem>

          <ContextMenuSeparator />

          <ContextMenuItem
            onSelect={() => {
              setDialogMode('settings');
              setDialogOpen(true);
            }}
          >
            <RiEqualizerLine className="size-3.5 shrink-0" />
            <span>تنظیم سبک روزنوشت</span>
          </ContextMenuItem>

          <ContextMenuItem onSelect={() => void handleOpenTemplateEditor()}>
            <RiEditLine className="size-3.5 shrink-0" />
            <span>ویرایش دستی تمپلیت</span>
          </ContextMenuItem>

          {journalRootId && (
            <>
              <ContextMenuSeparator />
              <ContextMenuItem onSelect={handleOpenArchive}>
                <RiArchiveDrawerLine className="size-3.5 shrink-0" />
                <span>آرشیو روزنوشت‌ها</span>
              </ContextMenuItem>
            </>
          )}
        </ContextMenuContent>
      </ContextMenu>

      <JournalOnboardingDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        mode={dialogMode}
        dateKey={dateKey}
        onComplete={handleDialogComplete}
        onOpenTemplateEditor={() => void handleOpenTemplateEditor()}
      />
    </>
  );
};
