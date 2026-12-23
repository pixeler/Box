import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { Note, Task } from '@/types/models';
import { useMediaQuery } from '@/lib/device';

export type SidePanelView =
  | { kind: 'inbox' }
  | { kind: 'calendar' }
  | { kind: 'task'; task: Task }
  | { kind: 'note'; note: Note };

interface SidePanelContextValue {
  isDesktop: boolean;
  activeView: SidePanelView | null;
  isOpen: boolean;
  overviewVisible: boolean;
  width: number;
  expandedTask: Task | null;
  setWidth: React.Dispatch<React.SetStateAction<number>>;
  openInboxTab: () => void;
  openCalendarTab: () => void;
  /** Opens a task inside the side panel on desktop; returns true if handled in panel. */
  openTaskTab: (task: Task) => boolean;
  /** Opens a note inside the side panel on desktop; returns true if handled in panel. */
  openNoteTab: (note: Note) => boolean;
  toggleUtilityTab: (kind: 'inbox' | 'calendar') => void;
  togglePanel: () => void;
  closePanel: () => void;
  toggleOverview: () => void;
  setOverviewVisible: (visible: boolean) => void;
  updateTaskInTabs: (task: Task) => void;
  updateNoteInTabs: (note: Note) => void;
  removeTaskTab: (taskId: string) => void;
  removeNoteTab: (noteId: string) => void;
  expandTask: (task: Task) => void;
  clearExpandedTask: () => void;
}

const SidePanelContext = createContext<SidePanelContextValue | null>(null);

const SIDE_PANEL_WIDTH_KEY = 'box:side-panel-width';
const OVERVIEW_VISIBLE_KEY = 'box:overview-card-visible';
export const SIDE_PANEL_MIN_WIDTH = 320;
export const SIDE_PANEL_DEFAULT_WIDTH = 400;

export const clampSidePanelWidth = (value: number) => {
  const max = typeof window !== 'undefined' ? Math.round(window.innerWidth * 0.62) : 960;
  const upper = Math.max(SIDE_PANEL_MIN_WIDTH, max);
  return Math.min(upper, Math.max(SIDE_PANEL_MIN_WIDTH, Math.round(value)));
};

export const SidePanelProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const isDesktop = useMediaQuery('(min-width: 768px)');
  const [activeView, setActiveView] = useState<SidePanelView | null>({ kind: 'inbox' });
  const [isOpen, setIsOpen] = useState<boolean>(false);
  const [expandedTask, setExpandedTask] = useState<Task | null>(null);
  const [overviewVisible, setOverviewVisibleState] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    try {
      const saved = localStorage.getItem(OVERVIEW_VISIBLE_KEY);
      return saved === null ? true : saved === 'true';
    } catch {
      return true;
    }
  });
  const [width, setWidth] = useState<number>(() => {
    if (typeof window === 'undefined') return SIDE_PANEL_DEFAULT_WIDTH;
    try {
      const saved = Number(localStorage.getItem(SIDE_PANEL_WIDTH_KEY));
      return Number.isFinite(saved) && saved > 0
        ? clampSidePanelWidth(saved)
        : SIDE_PANEL_DEFAULT_WIDTH;
    } catch {
      return SIDE_PANEL_DEFAULT_WIDTH;
    }
  });

  useEffect(() => {
    if (!isDesktop) return;
    try {
      localStorage.setItem(SIDE_PANEL_WIDTH_KEY, String(width));
    } catch {}
  }, [isDesktop, width]);

  const setOverviewVisible = useCallback((visible: boolean) => {
    setOverviewVisibleState(visible);
    try {
      localStorage.setItem(OVERVIEW_VISIBLE_KEY, String(visible));
    } catch {}
  }, []);

  const openInboxTab = useCallback(() => {
    setActiveView({ kind: 'inbox' });
    setIsOpen(true);
  }, []);

  const openCalendarTab = useCallback(() => {
    setActiveView({ kind: 'calendar' });
    setIsOpen(true);
  }, []);

  const toggleUtilityTab = useCallback(
    (kind: 'inbox' | 'calendar') => {
      if (isOpen && activeView?.kind === kind) {
        setIsOpen(false);
        return;
      }
      setActiveView({ kind });
      setIsOpen(true);
    },
    [isOpen, activeView?.kind]
  );

  const openTaskTab = useCallback(
    (task: Task): boolean => {
      if (!isDesktop) return false;
      setActiveView({ kind: 'task', task });
      setIsOpen(true);
      return true;
    },
    [isDesktop]
  );

  const openNoteTab = useCallback(
    (note: Note): boolean => {
      if (!isDesktop) return false;
      setActiveView({ kind: 'note', note });
      setIsOpen(true);
      return true;
    },
    [isDesktop]
  );

  const closePanel = useCallback(() => {
    setIsOpen(false);
  }, []);

  const togglePanel = useCallback(() => {
    setIsOpen((prev) => {
      if (prev) return false;
      setActiveView((cur) => cur ?? { kind: 'inbox' });
      return true;
    });
  }, []);

  const toggleOverview = useCallback(() => {
    if (isOpen) {
      setIsOpen(false);
      setOverviewVisible(true);
      return;
    }
    setOverviewVisible(!overviewVisible);
  }, [isOpen, overviewVisible, setOverviewVisible]);

  const updateTaskInTabs = useCallback((task: Task) => {
    setActiveView((prev) =>
      prev?.kind === 'task' && prev.task.id === task.id ? { kind: 'task', task } : prev
    );
  }, []);

  const updateNoteInTabs = useCallback((note: Note) => {
    setActiveView((prev) =>
      prev?.kind === 'note' && prev.note.id === note.id ? { kind: 'note', note } : prev
    );
  }, []);

  const removeTaskTab = useCallback((taskId: string) => {
    setActiveView((prev) => {
      if (prev?.kind === 'task' && prev.task.id === taskId) {
        setIsOpen(false);
        return { kind: 'inbox' };
      }
      return prev;
    });
  }, []);

  const removeNoteTab = useCallback((noteId: string) => {
    setActiveView((prev) => {
      if (prev?.kind === 'note' && prev.note.id === noteId) {
        setIsOpen(false);
        return { kind: 'inbox' };
      }
      return prev;
    });
  }, []);

  const expandTask = useCallback((task: Task) => {
    setExpandedTask(task);
  }, []);

  const clearExpandedTask = useCallback(() => {
    setExpandedTask(null);
  }, []);

  useEffect(() => {
    const onOpenTaskEvent = (event: Event) => {
      const task = (event as CustomEvent<Task>).detail;
      if (task) openTaskTab(task);
    };
    window.addEventListener('box:open-task-panel', onOpenTaskEvent);
    return () => window.removeEventListener('box:open-task-panel', onOpenTaskEvent);
  }, [openTaskTab]);

  const value = useMemo<SidePanelContextValue>(
    () => ({
      isDesktop,
      activeView,
      isOpen,
      overviewVisible,
      width,
      expandedTask,
      setWidth,
      openInboxTab,
      openCalendarTab,
      openTaskTab,
      openNoteTab,
      toggleUtilityTab,
      togglePanel,
      closePanel,
      toggleOverview,
      setOverviewVisible,
      updateTaskInTabs,
      updateNoteInTabs,
      removeTaskTab,
      removeNoteTab,
      expandTask,
      clearExpandedTask,
    }),
    [
      isDesktop,
      activeView,
      isOpen,
      overviewVisible,
      width,
      expandedTask,
      openInboxTab,
      openCalendarTab,
      openTaskTab,
      openNoteTab,
      toggleUtilityTab,
      togglePanel,
      closePanel,
      toggleOverview,
      setOverviewVisible,
      updateTaskInTabs,
      updateNoteInTabs,
      removeTaskTab,
      removeNoteTab,
      expandTask,
      clearExpandedTask,
    ]
  );

  return <SidePanelContext.Provider value={value}>{children}</SidePanelContext.Provider>;
};

export function useSidePanel(): SidePanelContextValue {
  const ctx = useContext(SidePanelContext);
  if (!ctx) {
    throw new Error('useSidePanel must be used within a SidePanelProvider');
  }
  return ctx;
}

export function useSidePanelOptional(): SidePanelContextValue | null {
  return useContext(SidePanelContext);
}
