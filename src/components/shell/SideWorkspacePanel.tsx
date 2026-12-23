import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { EventItem, Note, Tag, Task } from '@/types/models';
import { eventRepo, tagRepo, taskRepo } from '@/repositories';
import { DATA_CHANGED_EVENT } from '@/lib/ai/refresh';
import { syncManager } from '@/lib/sync';
import { InboxPanel } from '@/components/tasks/InboxPanel';
import { MiniCalendarPanel } from './MiniCalendarPanel';
import { NoteEditModal } from '@/components/notebook/LazyNoteEditModal';
import { TaskEditModal } from '@/components/task/LazyTaskEditModal';
import { useNotebook } from '@/components/notebook/NotebookContext';
import {
  clampSidePanelWidth,
  SIDE_PANEL_MIN_WIDTH,
  useSidePanel,
} from './SidePanelContext';
import { cn } from '@/lib/utils';

interface SideWorkspacePanelProps {
  selectedDateKey: string;
  dataVersion?: number;
  onSelectDate: (dateKey: string) => void;
  onOpenAdd: () => void;
  onOpenAddForDate: (dateKey: string) => void;
  onOpenAllTasks: () => void;
  onOpenFullCalendar: () => void;
  onDataChanged: () => void;
  onResizingChange?: (resizing: boolean) => void;
}

/**
 * Unified, resizable side workspace panel (no tab bar):
 * Shows one active view at a time — «همه کارها», «تقویم کوچک», an open Task,
 * or an open Note — and updates immediately when another item is clicked.
 */
export const SideWorkspacePanel: React.FC<SideWorkspacePanelProps> = ({
  selectedDateKey,
  dataVersion = 0,
  onSelectDate,
  onOpenAdd,
  onOpenAddForDate,
  onOpenAllTasks,
  onOpenFullCalendar,
  onDataChanged,
  onResizingChange,
}) => {
  const {
    activeView,
    isOpen,
    width,
    setWidth,
    closePanel,
    updateTaskInTabs,
    updateNoteInTabs,
    removeTaskTab,
    expandTask,
  } = useSidePanel();

  const {
    boxes,
    notes: cachedNotes,
    openNoteInPage,
    setCurrentFolderId,
    loadData: reloadNotebook,
    syncNoteInCache,
  } = useNotebook();

  const [tasks, setTasks] = useState<Task[]>([]);
  const [events, setEvents] = useState<EventItem[]>([]);
  const [tagsMap, setTagsMap] = useState<Record<string, Tag>>({});
  const [loading, setLoading] = useState(true);
  const [hasLoadedOnce, setHasLoadedOnce] = useState(false);
  const [isResizing, setIsResizing] = useState(false);
  const resizeRef = useRef<{ startX: number; startWidth: number } | null>(null);

  const loadPanelData = useCallback(async () => {
    try {
      const [allTasks, allEvents, allTags] = await Promise.all([
        taskRepo.list(),
        eventRepo.list(),
        tagRepo.listAll(),
      ]);
      const nextTags: Record<string, Tag> = {};
      allTags.forEach((t) => {
        nextTags[t.id] = t;
      });
      setTasks(allTasks);
      setEvents(allEvents);
      setTagsMap(nextTags);
      setHasLoadedOnce(true);
    } catch (err) {
      console.error('Failed to load side panel data:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!isOpen && !hasLoadedOnce) return;
    void loadPanelData();
  }, [isOpen, dataVersion, hasLoadedOnce, loadPanelData]);

  useEffect(() => {
    const refresh = () => {
      if (isOpen) void loadPanelData();
    };
    window.addEventListener(DATA_CHANGED_EVENT, refresh);
    window.addEventListener('task-updated', refresh);
    const unsubSync = syncManager.onDataChange(refresh);
    return () => {
      window.removeEventListener(DATA_CHANGED_EVENT, refresh);
      window.removeEventListener('task-updated', refresh);
      unsubSync();
    };
  }, [isOpen, loadPanelData]);

  const handleStatusChanged = useCallback(() => {
    void loadPanelData();
    onDataChanged();
  }, [loadPanelData, onDataChanged]);

  const startResize = (event: React.PointerEvent<HTMLDivElement>) => {
    event.preventDefault();
    resizeRef.current = { startX: event.clientX, startWidth: width };
    setIsResizing(true);
    onResizingChange?.(true);
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const moveResize = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!resizeRef.current) return;
    const delta = event.clientX - resizeRef.current.startX;
    setWidth(clampSidePanelWidth(resizeRef.current.startWidth + delta));
  };

  const endResize = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!resizeRef.current) return;
    resizeRef.current = null;
    setIsResizing(false);
    onResizingChange?.(false);
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  };

  const getFolderTrail = useCallback(
    (note: Note) => {
      const chain: { id: string; title: string }[] = [];
      const seen = new Set<string>();
      let cursorId: string | null | undefined = note.box_id ?? null;
      while (cursorId && !seen.has(cursorId)) {
        seen.add(cursorId);
        const box = boxes.find((item) => item.id === cursorId);
        if (!box) break;
        chain.unshift({ id: box.id, title: box.title });
        cursorId = box.parent_id ?? null;
      }
      return chain;
    },
    [boxes]
  );

  const activeNote =
    activeView?.kind === 'note'
      ? cachedNotes.find((n) => n.id === activeView.note.id) ?? activeView.note
      : null;

  const activeTask =
    activeView?.kind === 'task'
      ? tasks.find((t) => t.id === activeView.task.id) ?? activeView.task
      : null;

  return (
    <>
      {isOpen && (
        <div
          role="separator"
          aria-orientation="vertical"
          aria-label="تغییر عرض پنل کناری"
          aria-valuemin={SIDE_PANEL_MIN_WIDTH}
          aria-valuenow={width}
          tabIndex={0}
          onPointerDown={startResize}
          onPointerMove={moveResize}
          onPointerUp={endResize}
          onPointerCancel={endResize}
          className="group/side-resize z-10 -mx-0.5 w-2.5 shrink-0 cursor-col-resize touch-none"
        >
          <span
            className={cn(
              'mx-auto block h-full w-px transition-colors',
              isResizing
                ? 'bg-foreground/25'
                : 'bg-transparent group-hover/side-resize:bg-foreground/15'
            )}
          />
        </div>
      )}

      <div
        dir="rtl"
        aria-hidden={!isOpen}
        className={cn(
          'app-utility-panel-wrap min-h-0 shrink-0 overflow-hidden',
          !isResizing &&
            'transition-[width,opacity] duration-250 ease-[cubic-bezier(0.16,1,0.3,1)] motion-reduce:transition-none'
        )}
        style={{
          width: isOpen ? width : 0,
          opacity: isOpen ? 1 : 0,
          pointerEvents: isOpen ? 'auto' : 'none',
        }}
      >
        <div
          className="app-shell-main-surface flex h-full min-h-0 flex-col overflow-hidden rounded-[22px] bg-background"
          style={{ width }}
        >
          <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
            {isOpen && activeView?.kind === 'inbox' && (
              <InboxPanel
                className="h-full w-full rounded-none border-0 bg-transparent"
                tasks={tasks}
                tagsMap={tagsMap}
                onStatusChanged={handleStatusChanged}
                onOpenAdd={onOpenAdd}
                onOpenAll={() => {
                  closePanel();
                  onOpenAllTasks();
                }}
                onClose={closePanel}
                loading={loading && !hasLoadedOnce}
              />
            )}

            {isOpen && activeView?.kind === 'calendar' && (
              <MiniCalendarPanel
                selectedDateKey={selectedDateKey}
                onSelectDate={onSelectDate}
                tasks={tasks}
                events={events}
                tagsMap={tagsMap}
                onStatusChanged={handleStatusChanged}
                onOpenAddForDate={onOpenAddForDate}
                onOpenFullCalendar={() => {
                  closePanel();
                  onOpenFullCalendar();
                }}
                onClose={closePanel}
              />
            )}

            {isOpen && activeView?.kind === 'note' && activeNote && (
              <NoteEditModal
                key={activeNote.id}
                note={activeNote}
                isOpen={true}
                inlineMode="peek"
                onExpandToPage={() => {
                  closePanel();
                  openNoteInPage(activeNote);
                }}
                folderTrail={getFolderTrail(activeNote)}
                onOpenFolder={(folderId) => {
                  closePanel();
                  setCurrentFolderId(folderId);
                }}
                onClose={closePanel}
                onSaved={(savedNote) => {
                  if (savedNote) {
                    syncNoteInCache(savedNote);
                    updateNoteInTabs(savedNote);
                  } else {
                    void reloadNotebook();
                  }
                }}
              />
            )}

            {isOpen && activeView?.kind === 'task' && activeTask && (
              <TaskEditModal
                key={activeTask.id}
                task={activeTask}
                isOpen={true}
                inlineMode="panel"
                onExpand={() => expandTask(activeTask)}
                onClose={closePanel}
                onSaved={handleStatusChanged}
                onTitleChange={(nextTitle) =>
                  updateTaskInTabs({ ...activeTask, title: nextTitle })
                }
                onDeleted={(taskId) => removeTaskTab(taskId)}
              />
            )}
          </div>
        </div>
      </div>
    </>
  );
};
