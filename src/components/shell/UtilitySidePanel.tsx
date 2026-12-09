import React, { useCallback, useEffect, useState } from 'react';
import type { EventItem, Tag, Task } from '@/types/models';
import { eventRepo, tagRepo, taskRepo } from '@/repositories';
import { DATA_CHANGED_EVENT } from '@/lib/ai/refresh';
import { syncManager } from '@/lib/sync';
import { InboxPanel } from '@/components/tasks/InboxPanel';
import { MiniCalendarPanel } from './MiniCalendarPanel';
import type { UtilityPanelTab } from './TopUtilityBar';
import { cn } from '@/lib/utils';

interface UtilitySidePanelProps {
  open: boolean;
  tab: UtilityPanelTab;
  selectedDateKey: string;
  dataVersion?: number;
  onSelectDate: (dateKey: string) => void;
  onOpenAdd: () => void;
  onOpenAddForDate: (dateKey: string) => void;
  onOpenAllTasks: () => void;
  onOpenFullCalendar: () => void;
  onDataChanged: () => void;
  onClose: () => void;
}

const PANEL_WIDTH = 356;

/**
 * Secondary right/left utility sidebar controlled from the fixed top bar:
 * hosts «همه کارها», «تقویم کوچک», and «دستیار هوش مصنوعی جعبه» in one
 * unified, smoothly collapsible surface that works across every screen.
 */
export const UtilitySidePanel: React.FC<UtilitySidePanelProps> = ({
  open,
  tab,
  selectedDateKey,
  dataVersion = 0,
  onSelectDate,
  onOpenAdd,
  onOpenAddForDate,
  onOpenAllTasks,
  onOpenFullCalendar,
  onDataChanged,
  onClose,
}) => {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [events, setEvents] = useState<EventItem[]>([]);
  const [tagsMap, setTagsMap] = useState<Record<string, Tag>>({});
  const [loading, setLoading] = useState(true);
  const [hasLoadedOnce, setHasLoadedOnce] = useState(false);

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
      console.error('Failed to load utility panel data:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!open && !hasLoadedOnce) return;
    if (tab === 'inbox' || tab === 'calendar') {
      void loadPanelData();
    }
  }, [open, tab, dataVersion, hasLoadedOnce, loadPanelData]);

  useEffect(() => {
    const refresh = () => {
      if (open && (tab === 'inbox' || tab === 'calendar')) {
        void loadPanelData();
      }
    };
    window.addEventListener(DATA_CHANGED_EVENT, refresh);
    const unsubSync = syncManager.onDataChange(refresh);
    return () => {
      window.removeEventListener(DATA_CHANGED_EVENT, refresh);
      unsubSync();
    };
  }, [open, tab, loadPanelData]);

  const handleStatusChanged = () => {
    void loadPanelData();
    onDataChanged();
  };

  return (
    <div
      dir="rtl"
      aria-hidden={!open}
      className={cn(
        'app-utility-panel-wrap min-h-0 shrink-0 overflow-hidden transition-[width,margin,opacity] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] motion-reduce:transition-none'
      )}
      style={{
        width: open ? PANEL_WIDTH : 0,
        marginInlineStart: open ? 8 : 0,
        opacity: open ? 1 : 0,
        pointerEvents: open ? 'auto' : 'none',
      }}
    >
      <div
        className="app-shell-main-surface flex h-full min-h-0 flex-col overflow-hidden rounded-[22px] bg-background"
        style={{ width: PANEL_WIDTH }}
      >
        {tab === 'inbox' && (
          <InboxPanel
            className="h-full w-full rounded-none border-0 bg-transparent"
            tasks={tasks}
            tagsMap={tagsMap}
            onStatusChanged={handleStatusChanged}
            onOpenAdd={onOpenAdd}
            onOpenAll={onOpenAllTasks}
            onClose={onClose}
            loading={loading && !hasLoadedOnce}
          />
        )}

        {tab === 'calendar' && (
          <MiniCalendarPanel
            selectedDateKey={selectedDateKey}
            onSelectDate={onSelectDate}
            tasks={tasks}
            events={events}
            tagsMap={tagsMap}
            onStatusChanged={handleStatusChanged}
            onOpenAddForDate={onOpenAddForDate}
            onOpenFullCalendar={onOpenFullCalendar}
            onClose={onClose}
          />
        )}
      </div>
    </div>
  );
};
