import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Task } from '@/types/models';
import type { ActiveTab } from '@/lib/router';
import type { SettingsSection } from '@/components/profile/settingsTypes';
import { useMediaQuery } from '@/lib/device';
import { cn } from '@/lib/utils';
import { taskRepo } from '@/repositories';
import { DATA_CHANGED_EVENT } from '@/lib/ai/refresh';
import { syncManager } from '@/lib/sync';
import { Sidebar } from './Sidebar';
import { TopUtilityBar, type UtilityPanelTab } from './TopUtilityBar';
import { UtilitySidePanel } from './UtilitySidePanel';
import { SideWorkspacePanel } from './SideWorkspacePanel';
import { SidePanelOverviewCard } from './SidePanelOverviewCard';
import { useSidePanel } from './SidePanelContext';
import { MobileTopBar } from './MobileTopBar';
import { MobileTabBar } from './MobileTabBar';
import { useNotebook } from '@/components/notebook/NotebookContext';
import { NoteEditModal } from '@/components/notebook/LazyNoteEditModal';
import { TaskEditModal } from '@/components/task/LazyTaskEditModal';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/dialog';

interface AppShellProps {
  activeTab: ActiveTab;
  onTabChange: (tab: ActiveTab) => void;
  canGoBack: boolean;
  canGoForward: boolean;
  onBack: () => void;
  onForward: () => void;
  onOpenAdd: () => void;
  onOpenAddForDate: (dateKey: string) => void;
  onOpenNote: () => void;
  onOpenSearch: () => void;
  onOpenSettings: (section?: SettingsSection) => void;
  onOpenAuth: () => void;
  onOpenTask: (task: Task) => void;
  selectedDateKey: string;
  onSelectDate: (dateKey: string) => void;
  onOpenAllTasks: () => void;
  onOpenFullCalendar: () => void;
  onDataChanged: () => void;
  dataVersion?: number;
  children: React.ReactNode;
}

const SIDEBAR_COLLAPSED_KEY = 'second_brain_sidebar_collapsed';
const SIDEBAR_WIDTH_KEY = 'second_brain_sidebar_width';
const SIDEBAR_MIN = 220;
const SIDEBAR_MAX = 380;
const SIDEBAR_DEFAULT = 264;

const clampWidth = (value: number) =>
  Math.min(SIDEBAR_MAX, Math.max(SIDEBAR_MIN, Math.round(value)));

/**
 * The product frame:
 * - Fixed top utility bar (tablet & desktop) with sidebar toggle, history,
 *   breadcrumb slot, Overview launcher toggle, and Side Workspace toggle.
 * - Collapsible, resizable right sidebar (primary navigation).
 * - Detached rounded main workspace surface (hosting floating Overview card
 *   when the side panel is closed).
 * - Antigravity-inspired unified, resizable, tabbed left SideWorkspacePanel
 *   (همه کارها / تقویم کوچک / یادداشت‌های باز / کارهای باز).
 */
export const AppShell: React.FC<AppShellProps> = ({
  activeTab,
  onTabChange,
  canGoBack,
  canGoForward,
  onBack,
  onForward,
  onOpenAdd,
  onOpenAddForDate,
  onOpenNote,
  onOpenSearch,
  onOpenSettings,
  onOpenAuth,
  onOpenTask,
  selectedDateKey,
  onSelectDate,
  onOpenAllTasks,
  onOpenFullCalendar,
  onDataChanged,
  dataVersion = 0,
  children,
}) => {
  const isDesktop = useMediaQuery('(min-width: 768px)');
  const isTablet = useMediaQuery('(min-width: 768px)');
  const sidePanel = useSidePanel();

  const [collapsed, setCollapsed] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return localStorage.getItem(SIDEBAR_COLLAPSED_KEY) === 'true';
  });
  const [sidebarWidth, setSidebarWidth] = useState<number>(() => {
    if (typeof window === 'undefined') return SIDEBAR_DEFAULT;
    const saved = Number(localStorage.getItem(SIDEBAR_WIDTH_KEY));
    return Number.isFinite(saved) && saved > 0 ? clampWidth(saved) : SIDEBAR_DEFAULT;
  });
  const [tabletUtilityOpen, setTabletUtilityOpen] = useState<boolean>(false);
  const [tabletUtilityTab, setTabletUtilityTab] = useState<UtilityPanelTab>('inbox');
  const [isResizing, setIsResizing] = useState(false);
  const [isResizingSidePanel, setIsResizingSidePanel] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [openTasksCount, setOpenTasksCount] = useState<number>(0);
  const resizeRef = useRef<{ startX: number; startWidth: number } | null>(null);

  const {
    editingNote,
    noteEditModalOpen,
    noteDisplayMode,
    setNoteDisplayMode,
    closeNote,
    loadData: reloadNotebook,
    syncNoteInCache,
    boxes,
    notes,
    setCurrentFolderId,
  } = useNotebook();

  // Keep open tasks count fresh for the floating Overview card badge.
  const refreshOverviewCounts = useCallback(async () => {
    try {
      const all = await taskRepo.list();
      setOpenTasksCount(all.filter((t) => t.status !== 'done').length);
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    void refreshOverviewCounts();
  }, [dataVersion, refreshOverviewCounts]);

  useEffect(() => {
    const refresh = () => void refreshOverviewCounts();
    window.addEventListener(DATA_CHANGED_EVENT, refresh);
    window.addEventListener('task-updated', refresh);
    const unsub = syncManager.onDataChange(refresh);
    return () => {
      window.removeEventListener(DATA_CHANGED_EVENT, refresh);
      window.removeEventListener('task-updated', refresh);
      unsub();
    };
  }, [refreshOverviewCounts]);

  const recentNotes = useMemo(() => {
    return [...notes]
      .sort((a, b) => (b.updated_at || b.created_at || '').localeCompare(a.updated_at || a.created_at || ''))
      .slice(0, 5);
  }, [notes]);

  const noteFolderTrail = useMemo(() => {
    const chain: { id: string; title: string }[] = [];
    const seen = new Set<string>();
    let cursorId: string | null | undefined = editingNote?.box_id ?? null;
    while (cursorId && !seen.has(cursorId)) {
      seen.add(cursorId);
      const box = boxes.find((item) => item.id === cursorId);
      if (!box) break;
      chain.unshift({ id: box.id, title: box.title });
      cursorId = box.parent_id ?? null;
    }
    return chain;
  }, [boxes, editingNote?.box_id]);

  // Route desktop 'peek' note opens into the unified tabbed SideWorkspacePanel.
  useEffect(() => {
    if (!isDesktop || !noteEditModalOpen || !editingNote) return;
    if (noteDisplayMode === 'peek') {
      sidePanel.openNoteTab(editingNote);
      closeNote();
    } else {
      // Full-page or Zen note owns <main>: collapse side panel cleanly.
      sidePanel.closePanel();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isDesktop, noteEditModalOpen, editingNote?.id, noteDisplayMode]);

  // The dedicated full-page tasks route owns full width.
  useEffect(() => {
    if (activeTab === 'tasks') sidePanel.closePanel();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab]);

  const closePageNote = useCallback(() => closeNote(), [closeNote]);

  const isNoteOpen = Boolean(noteEditModalOpen && editingNote);
  const isNoteZen = Boolean(isNoteOpen && noteDisplayMode === 'zen');
  const isNotePageInline = Boolean(isNoteOpen && (!isDesktop || noteDisplayMode !== 'peek'));

  const toggleCollapsed = useCallback(() => {
    setCollapsed((previous) => {
      const next = !previous;
      try {
        localStorage.setItem(SIDEBAR_COLLAPSED_KEY, String(next));
      } catch {}
      return next;
    });
  }, []);

  useEffect(() => {
    if (isDesktop) {
      try {
        localStorage.setItem(SIDEBAR_WIDTH_KEY, String(sidebarWidth));
      } catch {}
    }
  }, [isDesktop, sidebarWidth]);

  useEffect(() => {
    if (isDesktop) return;
    setMobileMenuOpen(false);
  }, [isDesktop]);

  useEffect(() => {
    setMobileMenuOpen(false);
  }, [activeTab]);

  useEffect(() => {
    if (!isDesktop) return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey)) return;
      if (event.code !== 'KeyB' && event.key !== 'b' && event.key !== 'B' && event.key !== 'ذ') {
        return;
      }
      event.preventDefault();
      toggleCollapsed();
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isDesktop, toggleCollapsed]);

  const closeMobileMenu = useCallback(() => setMobileMenuOpen(false), []);

  const openAdd = useCallback(() => {
    setMobileMenuOpen(false);
    onOpenAdd();
  }, [onOpenAdd]);

  const openSettings = useCallback(
    (section?: SettingsSection) => {
      setMobileMenuOpen(false);
      onOpenSettings(section);
    },
    [onOpenSettings]
  );

  const openAuth = useCallback(() => {
    setMobileMenuOpen(false);
    onOpenAuth();
  }, [onOpenAuth]);

  const startResize = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!isDesktop || collapsed) return;
    event.preventDefault();
    resizeRef.current = { startX: event.clientX, startWidth: sidebarWidth };
    setIsResizing(true);
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const moveResize = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!resizeRef.current) return;
    const delta = resizeRef.current.startX - event.clientX;
    setSidebarWidth(clampWidth(resizeRef.current.startWidth + delta));
  };

  const endResize = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!resizeRef.current) return;
    resizeRef.current = null;
    setIsResizing(false);
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  };

  const resizeWithKeyboard = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (!isDesktop || collapsed) return;

    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      setSidebarWidth((width) => clampWidth(width + 16));
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      setSidebarWidth((width) => clampWidth(width - 16));
    } else if (event.key === 'Home') {
      event.preventDefault();
      setSidebarWidth(SIDEBAR_MIN);
    } else if (event.key === 'End') {
      event.preventDefault();
      setSidebarWidth(SIDEBAR_MAX);
    }
  };

  const resetWidth = () => setSidebarWidth(SIDEBAR_DEFAULT);

  const sidebarWidthPx = isNoteZen ? 0 : isDesktop ? (collapsed ? 64 : sidebarWidth) : 64;

  useEffect(() => {
    document.documentElement.style.setProperty('--app-sidebar-width', `${sidebarWidthPx}px`);
  }, [sidebarWidthPx]);

  const nav = { canGoBack, canGoForward, onBack, onForward };

  const handleToggleTopSidePanel = useCallback(() => {
    if (isDesktop) {
      sidePanel.togglePanel();
    } else {
      setTabletUtilityOpen((prev) => !prev);
    }
  }, [isDesktop, sidePanel]);

  const showFloatingOverview =
    isDesktop && !sidePanel.isOpen && sidePanel.overviewVisible && !isNoteZen && !isNotePageInline;

  return (
    <div
      dir="rtl"
      className={cn(
        'flex h-dvh w-full flex-col overflow-hidden bg-background font-sans text-foreground',
        isTablet && 'bg-sidebar',
        (isResizing || isResizingSidePanel) && 'cursor-col-resize select-none'
      )}
    >
      <a
        href="#app-content"
        className="sr-only focus:not-sr-only focus:absolute focus:right-3 focus:top-3 focus:z-[60] focus:rounded-md focus:bg-card focus:px-3 focus:py-2 focus:text-sm focus:text-foreground"
      >
        پرش به محتوا
      </a>

      {isTablet && !isNoteZen && (
        <TopUtilityBar
          canGoBack={canGoBack}
          canGoForward={canGoForward}
          onBack={onBack}
          onForward={onForward}
          onToggleSidebar={toggleCollapsed}
          sidebarCollapsed={collapsed}
          sidePanelOpen={isDesktop ? sidePanel.isOpen : tabletUtilityOpen}
          activeUtilityTab={
            isDesktop
              ? sidePanel.activeView?.kind === 'inbox' || sidePanel.activeView?.kind === 'calendar'
                ? sidePanel.activeView.kind
                : null
              : tabletUtilityTab
          }
          overviewVisible={sidePanel.overviewVisible}
          onSelectUtilityTab={(tab) => {
            if (isDesktop) {
              sidePanel.toggleUtilityTab(tab);
            } else {
              if (tabletUtilityOpen && tabletUtilityTab === tab) {
                setTabletUtilityOpen(false);
              } else {
                setTabletUtilityTab(tab);
                setTabletUtilityOpen(true);
              }
            }
          }}
          onToggleOverview={sidePanel.toggleOverview}
          onToggleSidePanel={handleToggleTopSidePanel}
        />
      )}

      <div className="flex min-h-0 w-full flex-1 overflow-hidden">
        {isTablet && !isNoteZen && (
          <div
            className={cn(
              'relative z-20 h-full shrink-0 overflow-visible',
              !isResizing &&
                'transition-[width] duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] motion-reduce:transition-none'
            )}
            style={{ width: sidebarWidthPx }}
          >
            <Sidebar
              activeTab={activeTab}
              compact={!isDesktop || collapsed}
              canCollapse={isDesktop}
              onToggleCollapsed={toggleCollapsed}
              onTabChange={onTabChange}
              onOpenAdd={openAdd}
              onOpenNote={onOpenNote}
              onOpenSearch={onOpenSearch}
              onOpenSettings={openSettings}
              onOpenAuth={openAuth}
              onOpenTask={onOpenTask}
              showNavControls={false}
              {...nav}
            />

            {isDesktop && !collapsed && (
              <div
                role="separator"
                aria-orientation="vertical"
                aria-label="تغییر عرض سایدبار"
                aria-valuemin={SIDEBAR_MIN}
                aria-valuemax={SIDEBAR_MAX}
                aria-valuenow={sidebarWidth}
                tabIndex={0}
                onPointerDown={startResize}
                onPointerMove={moveResize}
                onPointerUp={endResize}
                onPointerCancel={endResize}
                onDoubleClick={resetWidth}
                onKeyDown={resizeWithKeyboard}
                className="group/resize absolute inset-y-2 -left-1 z-40 w-2 cursor-col-resize touch-none"
              >
                <span
                  className={cn(
                    'mx-auto block h-full w-px transition-colors',
                    isResizing
                      ? 'bg-foreground/20'
                      : 'bg-transparent group-hover/resize:bg-foreground/15'
                  )}
                />
              </div>
            )}
          </div>
        )}

        <div
          className={cn(
            'app-shell-main-wrap relative z-0 flex min-h-0 min-w-0 flex-1 overflow-hidden',
            isTablet && !isNoteZen && 'pb-2.5 pe-2.5 ps-0 pt-0'
          )}
        >
          <div
            className={cn(
              'app-shell-main-surface relative flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-background',
              isTablet && !isNoteZen && 'rounded-[22px]'
            )}
          >
            {!isTablet && (
              <MobileTopBar
                onOpenMenu={() => setMobileMenuOpen(true)}
                onOpenAdd={openAdd}
              />
            )}

            <main id="app-content" className="relative flex min-h-0 flex-1 flex-col overflow-hidden">
              {isNotePageInline && editingNote ? (
                <div key={editingNote.id} className="note-page-enter flex min-h-0 flex-1 flex-col">
                  <NoteEditModal
                    note={editingNote}
                    isOpen={true}
                    inlineMode="page"
                    isZen={isNoteZen}
                    onChangeDisplayMode={(mode) => {
                      if (mode === 'peek' && isDesktop) {
                        sidePanel.openNoteTab(editingNote);
                        closeNote();
                        return;
                      }
                      setNoteDisplayMode(mode);
                    }}
                    folderTrail={noteFolderTrail}
                    onOpenFolder={(folderId) => {
                      closePageNote();
                      setCurrentFolderId(folderId);
                    }}
                    onClose={closePageNote}
                    onSaved={(savedNote) => {
                      if (savedNote) syncNoteInCache(savedNote);
                      else void reloadNotebook();
                    }}
                  />
                </div>
              ) : (
                children
              )}
            </main>

            {!isTablet && <MobileTabBar activeTab={activeTab} onTabChange={onTabChange} />}
          </div>

          {/* Antigravity-style Overview launcher card in a clean quiet rail beside <main> (zero content overlap) */}
          {showFloatingOverview && (
            <div className="ms-2 flex w-[236px] shrink-0 flex-col pt-0.5">
              <SidePanelOverviewCard
                openTasksCount={openTasksCount}
                recentNotes={recentNotes}
                onOpenNote={(note) => sidePanel.openNoteTab(note)}
                className="shadow-sm"
              />
            </div>
          )}

          {/* Unified Antigravity-style tabbed resizable SideWorkspacePanel (Desktop) */}
          {isDesktop && !isNoteZen && (
            <SideWorkspacePanel
              selectedDateKey={selectedDateKey}
              dataVersion={dataVersion}
              onSelectDate={onSelectDate}
              onOpenAdd={onOpenAdd}
              onOpenAddForDate={onOpenAddForDate}
              onOpenAllTasks={onOpenAllTasks}
              onOpenFullCalendar={onOpenFullCalendar}
              onDataChanged={onDataChanged}
              onResizingChange={setIsResizingSidePanel}
            />
          )}
        </div>
      </div>

      {/* Expanded full-window Task modal triggered from the side panel's Fullscreen button */}
      {sidePanel.expandedTask && (
        <TaskEditModal
          task={sidePanel.expandedTask}
          isOpen={Boolean(sidePanel.expandedTask)}
          onClose={sidePanel.clearExpandedTask}
          onSaved={onDataChanged}
        />
      )}

      {/* Tablet slide-over utility panel when screen is between 768px and 1023px */}
      {isTablet && !isDesktop && (
        <Dialog open={tabletUtilityOpen} onOpenChange={setTabletUtilityOpen}>
          <DialogContent className="left-0 right-auto top-10 flex h-[calc(100dvh-40px)] w-[min(360px,90vw)] max-w-none translate-x-0 translate-y-0 flex-col gap-0 overflow-hidden rounded-none rounded-tr-2xl border-e border-t border-border p-0 [&>button]:hidden">
            <DialogTitle className="sr-only">پنل کناری</DialogTitle>
            <DialogDescription className="sr-only">
              همه کارها و تقویم کوچک
            </DialogDescription>
            <div className="animate-drawer-in-left h-full min-h-0 w-full overflow-hidden bg-background">
              <UtilitySidePanel
                open={true}
                tab={tabletUtilityTab}
                selectedDateKey={selectedDateKey}
                dataVersion={dataVersion}
                onSelectDate={(key) => {
                  onSelectDate(key);
                }}
                onOpenAdd={onOpenAdd}
                onOpenAddForDate={onOpenAddForDate}
                onOpenAllTasks={() => {
                  setTabletUtilityOpen(false);
                  onOpenAllTasks();
                }}
                onOpenFullCalendar={() => {
                  setTabletUtilityOpen(false);
                  onOpenFullCalendar();
                }}
                onDataChanged={onDataChanged}
                onClose={() => setTabletUtilityOpen(false)}
              />
            </div>
          </DialogContent>
        </Dialog>
      )}

      <Dialog open={mobileMenuOpen} onOpenChange={setMobileMenuOpen}>
        <DialogContent className="left-auto right-0 top-0 flex h-dvh w-[min(300px,86vw)] max-w-none translate-x-0 translate-y-0 flex-col gap-0 overflow-hidden rounded-none border-0 p-0 [&>button]:hidden">
          <DialogTitle className="sr-only">منوی ناوبری</DialogTitle>
          <DialogDescription className="sr-only">
            دسترسی به امروز، تقویم، یادداشت‌ها، پوشه‌ها و تنظیمات
          </DialogDescription>
          <div className="animate-drawer-in-right h-full min-h-0 w-full min-w-0 overflow-hidden">
            <Sidebar
              activeTab={activeTab}
              onTabChange={onTabChange}
              onOpenAdd={openAdd}
              onOpenNote={onOpenNote}
              onOpenSearch={onOpenSearch}
              onOpenSettings={openSettings}
              onOpenAuth={openAuth}
              onOpenTask={onOpenTask}
              onNavigate={closeMobileMenu}
              onClose={closeMobileMenu}
              {...nav}
            />
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
};
