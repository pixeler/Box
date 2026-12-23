import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { Task } from '@/types/models';
import type { ActiveTab } from '@/components/navigation/BottomDock';
import type { SettingsSection } from '@/components/profile/settingsTypes';
import { useMediaQuery } from '@/lib/device';
import { cn } from '@/lib/utils';
import { Sidebar } from './Sidebar';
import { TopUtilityBar, type UtilityPanelTab } from './TopUtilityBar';
import { UtilitySidePanel } from './UtilitySidePanel';
import { MobileTopBar } from './MobileTopBar';
import { MobileTabBar } from './MobileTabBar';
import { useNotebook } from '@/components/notebook/NotebookContext';
import { NoteEditModal } from '@/components/notebook/LazyNoteEditModal';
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
const UTILITY_OPEN_KEY = 'box:utility-panel-open';
const UTILITY_TAB_KEY = 'box:utility-panel-tab';
const SIDEBAR_MIN = 220;
const SIDEBAR_MAX = 380;
const SIDEBAR_DEFAULT = 264;

const clampWidth = (value: number) =>
  Math.min(SIDEBAR_MAX, Math.max(SIDEBAR_MIN, Math.round(value)));

const readUtilityTab = (): UtilityPanelTab => {
  try {
    const saved = localStorage.getItem(UTILITY_TAB_KEY);
    if (saved === 'inbox' || saved === 'calendar') {
      return saved;
    }
  } catch {
    /* Storage disabled */
  }
  return 'inbox';
};

/**
 * The product frame:
 * - Fixed top utility bar (tablet & desktop) with sidebar toggle, history,
 *   centered search bar, quick-create menu, and secondary panel switches.
 * - Collapsible, resizable right sidebar (primary navigation).
 * - Detached rounded main workspace surface.
 * - Smoothly collapsible left utility panel (همه کارها / تقویم / دستیار هوش مصنوعی).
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
  const isDesktop = useMediaQuery('(min-width: 1024px)');
  const isTablet = useMediaQuery('(min-width: 768px)');
  const [collapsed, setCollapsed] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return localStorage.getItem(SIDEBAR_COLLAPSED_KEY) === 'true';
  });
  const [sidebarWidth, setSidebarWidth] = useState<number>(() => {
    if (typeof window === 'undefined') return SIDEBAR_DEFAULT;
    const saved = Number(localStorage.getItem(SIDEBAR_WIDTH_KEY));
    return Number.isFinite(saved) && saved > 0 ? clampWidth(saved) : SIDEBAR_DEFAULT;
  });
  const [utilityOpen, setUtilityOpen] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const saved = localStorage.getItem(UTILITY_OPEN_KEY);
    return saved === null ? true : saved === 'true';
  });
  const [utilityTab, setUtilityTab] = useState<UtilityPanelTab>(readUtilityTab);
  const [isResizing, setIsResizing] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const resizeRef = useRef<{ startX: number; startWidth: number } | null>(null);

  const {
    editingNote,
    noteEditModalOpen,
    noteDisplayMode,
    expandNoteToPage,
    closeNote,
    loadData: reloadNotebook,
    boxes,
    setCurrentFolderId,
  } = useNotebook();

  const noteFolderTrail = React.useMemo(() => {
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

  // Closing a full-page note keeps it mounted for one beat so it can slide out
  // instead of vanishing; the page behind it is revealed by that motion.
  const [pageNoteClosing, setPageNoteClosing] = useState(false);
  const closePageNote = useCallback(() => {
    const reduceMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduceMotion) {
      closeNote();
      return;
    }
    setPageNoteClosing(true);
    window.setTimeout(() => {
      setPageNoteClosing(false);
      closeNote();
    }, 170);
  }, [closeNote]);

  const isNoteOpen = Boolean(noteEditModalOpen && editingNote);
  const isNotePeekDesktop = Boolean(isDesktop && isNoteOpen && noteDisplayMode === 'peek');
  const isNotePageInline = Boolean(isNoteOpen && (!isDesktop || noteDisplayMode === 'page'));

  const toggleCollapsed = useCallback(() => {
    setCollapsed((previous) => {
      const next = !previous;
      try {
        localStorage.setItem(SIDEBAR_COLLAPSED_KEY, String(next));
      } catch {}
      return next;
    });
  }, []);

  const persistUtility = useCallback((nextOpen: boolean, nextTab: UtilityPanelTab) => {
    setUtilityOpen(nextOpen);
    setUtilityTab(nextTab);
    try {
      localStorage.setItem(UTILITY_OPEN_KEY, String(nextOpen));
      localStorage.setItem(UTILITY_TAB_KEY, nextTab);
    } catch {}
  }, []);

  const handleSelectUtilityTab = useCallback(
    (tab: UtilityPanelTab) => {
      // The peek column and the left panel cannot share the width: the note
      // takes the whole page and the panel opens beside it.
      if (isNotePeekDesktop) {
        expandNoteToPage();
        persistUtility(true, tab);
        return;
      }
      if (utilityOpen && utilityTab === tab) {
        persistUtility(false, tab);
      } else {
        persistUtility(true, tab);
      }
    },
    [utilityOpen, utilityTab, persistUtility, isNotePeekDesktop, expandNoteToPage]
  );

  const handleToggleUtilityPanel = useCallback(() => {
    persistUtility(!utilityOpen, utilityTab);
  }, [utilityOpen, utilityTab, persistUtility]);

  const handleCloseUtilityPanel = useCallback(() => {
    persistUtility(false, utilityTab);
  }, [utilityTab, persistUtility]);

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

  const sidebarWidthPx = isDesktop ? (collapsed ? 64 : sidebarWidth) : 64;

  // Fullscreen notes sit beside the real sidebar instead of covering it.
  useEffect(() => {
    document.documentElement.style.setProperty('--app-sidebar-width', `${sidebarWidthPx}px`);
  }, [sidebarWidthPx]);

  const nav = { canGoBack, canGoForward, onBack, onForward };

  return (
    <div
      dir="rtl"
      className={cn(
        'flex h-dvh w-full flex-col overflow-hidden bg-background font-sans text-foreground',
        isTablet && 'bg-sidebar',
        isResizing && 'cursor-col-resize select-none'
      )}
    >
      <a
        href="#app-content"
        className="sr-only focus:not-sr-only focus:absolute focus:right-3 focus:top-3 focus:z-[60] focus:rounded-md focus:bg-card focus:px-3 focus:py-2 focus:text-sm focus:text-foreground"
      >
        پرش به محتوا
      </a>

      {isTablet && (
        <TopUtilityBar
          canGoBack={canGoBack}
          canGoForward={canGoForward}
          onBack={onBack}
          onForward={onForward}
          onToggleSidebar={toggleCollapsed}
          sidebarCollapsed={collapsed}
          onOpenAdd={onOpenAdd}
          onOpenNote={onOpenNote}
          utilityOpen={utilityOpen}
          utilityTab={utilityTab}
          onSelectUtilityTab={handleSelectUtilityTab}
          onToggleUtilityPanel={handleToggleUtilityPanel}
        />
      )}

      <div className="flex min-h-0 w-full flex-1 overflow-hidden">
        {isTablet && (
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
            isTablet && 'pb-2.5 pe-2.5 ps-0 pt-0'
          )}
        >
          <div
            className={cn(
              'app-shell-main-surface flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-background',
              isTablet && 'rounded-[22px]'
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
                <div
                  key={editingNote.id}
                  className={cn(
                    'flex min-h-0 flex-1 flex-col',
                    pageNoteClosing ? 'note-page-exit' : 'note-page-enter'
                  )}
                >
                  <NoteEditModal
                    note={editingNote}
                    isOpen={true}
                    inlineMode="page"
                    folderTrail={noteFolderTrail}
                    onOpenFolder={(folderId) => {
                      closePageNote();
                      setCurrentFolderId(folderId);
                    }}
                    onClose={closePageNote}
                    onSaved={reloadNotebook}
                  />
                </div>
              ) : (
                children
              )}
            </main>

            {!isTablet && <MobileTabBar activeTab={activeTab} onTabChange={onTabChange} />}
          </div>

          {isDesktop && (
            <div
              dir="rtl"
              aria-hidden={!isNotePeekDesktop}
              className="min-h-0 shrink-0 overflow-hidden transition-[width,margin,opacity] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] motion-reduce:transition-none"
              style={{
                width: isNotePeekDesktop ? 440 : 0,
                marginInlineStart: isNotePeekDesktop ? 8 : 0,
                opacity: isNotePeekDesktop ? 1 : 0,
                pointerEvents: isNotePeekDesktop ? 'auto' : 'none',
              }}
            >
              <div
                className="app-shell-main-surface flex h-full min-h-0 flex-col overflow-hidden rounded-[22px] bg-background"
                style={{ width: 440 }}
              >
                {isNotePeekDesktop && editingNote && (
                  <NoteEditModal
                    key={editingNote.id}
                    note={editingNote}
                    isOpen={true}
                    inlineMode="peek"
                    onExpandToPage={expandNoteToPage}
                    folderTrail={noteFolderTrail}
                    onOpenFolder={(folderId) => {
                      closeNote();
                      setCurrentFolderId(folderId);
                    }}
                    onClose={closeNote}
                    onSaved={reloadNotebook}
                  />
                )}
              </div>
            </div>
          )}

          {isDesktop && (
            <UtilitySidePanel
              open={utilityOpen && !isNotePeekDesktop}
              tab={utilityTab}
              selectedDateKey={selectedDateKey}
              dataVersion={dataVersion}
              onSelectDate={onSelectDate}
              onOpenAdd={onOpenAdd}
              onOpenAddForDate={onOpenAddForDate}
              onOpenAllTasks={onOpenAllTasks}
              onOpenFullCalendar={onOpenFullCalendar}
              onDataChanged={onDataChanged}
              onClose={handleCloseUtilityPanel}
            />
          )}
        </div>
      </div>

      {/* Tablet slide-over utility panel when screen is between 768px and 1023px */}
      {isTablet && !isDesktop && (
        <Dialog open={utilityOpen} onOpenChange={(next) => persistUtility(next, utilityTab)}>
          <DialogContent className="left-0 right-auto top-10 flex h-[calc(100dvh-40px)] w-[min(360px,90vw)] max-w-none translate-x-0 translate-y-0 flex-col gap-0 overflow-hidden rounded-none rounded-tr-2xl border-e border-t border-border p-0 [&>button]:hidden">
            <DialogTitle className="sr-only">پنل کناری</DialogTitle>
            <DialogDescription className="sr-only">
              همه کارها، تقویم کوچک و دستیار هوش مصنوعی
            </DialogDescription>
            <div className="animate-drawer-in-left h-full min-h-0 w-full overflow-hidden bg-background">
              <UtilitySidePanel
                open={true}
                tab={utilityTab}
                selectedDateKey={selectedDateKey}
                dataVersion={dataVersion}
                onSelectDate={(key) => {
                  onSelectDate(key);
                }}
                onOpenAdd={onOpenAdd}
                onOpenAddForDate={onOpenAddForDate}
                onOpenAllTasks={() => {
                  handleCloseUtilityPanel();
                  onOpenAllTasks();
                }}
                onOpenFullCalendar={() => {
                  handleCloseUtilityPanel();
                  onOpenFullCalendar();
                }}
                onDataChanged={onDataChanged}
                onClose={handleCloseUtilityPanel}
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
