import { useState, useEffect, useCallback, useRef, lazy, Suspense } from 'react';
import { AppShell } from './components/shell/AppShell';
import { MobileScrollArea } from './components/layout/MobileScrollArea';
import { QuickCaptureInput } from './components/capture/QuickCaptureInput';
import { JournalButton } from './components/notebook/JournalButton';
import { DayStream } from './components/stream/DayStream';
import { TasksView, type TaskRange } from './components/tasks/TasksView';
import { PinnedSection } from './components/stream/PinnedSection';
import { NotebookProvider, useNotebook } from './components/notebook/NotebookContext';
import { TagsView } from './components/notebook/TagsView';
import { NoteEditModal } from './components/notebook/LazyNoteEditModal';
import type { SettingsSection } from './components/profile/settingsTypes';
import type { ActiveTab } from './components/navigation/BottomDock';
import { ToastContainer } from './components/ui/Toast';
import { AssistantDock } from './components/assistant/AssistantDock';
import { startMcpBridge } from './lib/ai/mcpBridge';
import { DATA_CHANGED_EVENT } from './lib/ai/refresh';
import { FocusDesktopListener, FocusMiniBar, FocusTaskListener } from './components/focus/FocusMiniBar';

// Heavy, non-first-screen views are split out of the boot bundle. They are
// prefetched while the app is idle, so switching tabs still feels instant.
const NotebookView = lazy(() =>
  import('./components/notebook/NotebookView').then((m) => ({ default: m.NotebookView }))
);
import { syncManager, type SyncState } from './lib/sync';
const FocusView = lazy(() =>
  import('./components/focus/FocusView').then((m) => ({ default: m.FocusView }))
);
const CalendarView = lazy(() =>
  import('./components/calendar/CalendarView').then((m) => ({ default: m.CalendarView }))
);

/**
 * Overlays carry a lot of weight (the settings screen, the MiniSearch index,
 * the auth forms) and none of it is needed for the first paint, so each one
 * loads the first time it is opened.
 */
const SettingsDialog = lazy(() =>
  import('./components/settings/SettingsDialog').then((m) => ({ default: m.SettingsDialog }))
);
const UpcomingView = lazy(() =>
  import('./components/tasks/UpcomingView').then((m) => ({ default: m.UpcomingView }))
);
const SavedView = lazy(() =>
  import('./components/saved/SavedView').then((m) => ({ default: m.SavedView }))
);
const CollectionsView = lazy(() =>
  import('./components/collections/CollectionsView').then((m) => ({
    default: m.CollectionsView,
  }))
);
const SearchModal = lazy(() =>
  import('./components/search/SearchModal').then((m) => ({ default: m.SearchModal }))
);
const LoginModal = lazy(() =>
  import('./components/auth/LoginModal').then((m) => ({ default: m.LoginModal }))
);
const ReviewView = lazy(() => import('./components/review/ReviewView'));

import { getDailyQuote } from './lib/quotes';
import { goBack, goForward, navigate, parseHash, useRoute } from './lib/router';
import { runWhenIdle } from './lib/idle';

import { taskRepo, noteRepo, eventRepo, tagRepo } from './repositories';
import type { Note } from './types/models';
import { syncWidgetData } from './lib/widget';
import {
  getTodayJalaliKey,
  formatJalaliKey,
  getJalaliDate,
  extractDateOnly,
  addJalaliDays,
} from './lib/jalali';
import { isTaskOccurringOnDate } from './lib/recurrence';
import { checkAndSeedOnboarding } from './lib/seed';
import { type ThemeId, getStoredTheme, applyTheme } from './lib/theme';
import { applyAppearance, getStoredAppearance } from './lib/appearance';
import type { Task, EventItem, Tag, TimeOfDay } from './types/models';
import { DailyGoalCelebration } from './components/common/DailyGoalCelebration';
import { useAuth } from './lib/auth';
import { AuthWall } from './components/auth/AuthWall';
import { OnboardingDialog, ONBOARDING_DONE_KEY } from './components/onboarding/OnboardingDialog';
import { IS_CLOUD_BUILD } from './lib/localData';
import { markWeeklyReviewSeen, shouldPromptWeeklyReview } from './lib/review';

/** Global listener for creating notes from outside NotebookProvider + template editor window.
 *  Regular notes now render inline inside AppShell (side-peek on first click, full workspace page when expanded). */
const GlobalNoteEditor = () => {
  const {
    loadData,
    handleCreateNewNote,
    editingTemplate,
    setEditingTemplate,
    templateEditorOpen,
    setTemplateEditorOpen,
    openNoteInPeek,
  } = useNotebook();

  // The shell's own "new note" button lives outside this provider's tree, so
  // it asks for a note through an event instead of a second copy of the handler.
  useEffect(() => {
    const open = () => handleCreateNewNote();
    const openPeek = (e: Event) => {
      const note = (e as CustomEvent<Note>).detail;
      if (note) openNoteInPeek(note);
    };
    window.addEventListener('box:new-note', open);
    window.addEventListener('box:open-note-peek', openPeek);
    return () => {
      window.removeEventListener('box:new-note', open);
      window.removeEventListener('box:open-note-peek', openPeek);
    };
  }, [handleCreateNewNote, openNoteInPeek]);

  return (
    <>
      {/* A template is written in the same window as a note. */}
      {editingTemplate && (
        <NoteEditModal
          key={editingTemplate.id}
          note={null}
          template={editingTemplate}
          isOpen={templateEditorOpen}
          initialViewMode="center"
          onSaved={loadData}
          onTemplateSaved={loadData}
          onClose={() => {
            setTemplateEditorOpen(false);
            setEditingTemplate(null);
          }}
        />
      )}
    </>
  );
};

export function App() {
  const { user, ready: authReady } = useAuth();
  // In a cloud build the local database belongs to exactly one account, so
  // nothing renders until that account is known and signed in.
  const requiresSignIn = IS_CLOUD_BUILD && !user;
  const locked = !authReady || requiresSignIn;

  const [onboardingOpen, setOnboardingOpen] = useState(false);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [reviewTab, setReviewTab] = useState<'report' | 'week'>('report');

  // The address owns navigation now: tabs, folders and the open note all come
  // from the hash, so back/forward and deep links behave like a browser.
  const { route, canGoBack, canGoForward } = useRoute();
  const activeTab = route.tab;
  const setActiveTab = useCallback((tab: ActiveTab) => {
    navigate({ tab, folderId: parseHash(window.location.hash).folderId, noteId: null, section: null });
  }, []);
  // Initialize dynamically to today's actual Shamsi date
  const [selectedDateKey, setSelectedDateKey] = useState<string>(() => getTodayJalaliKey());
  const [displayedDateKey, setDisplayedDateKey] = useState<string>(() => getTodayJalaliKey());
  const [wallpaper, setWallpaper] = useState<string>(() => {
    const saved = localStorage.getItem('second_brain_wallpaper');
    if (!saved || saved === 'clean-snow') return 'wafer-sky';
    return saved;
  });
  const [theme, setTheme] = useState<ThemeId>(() => getStoredTheme());
  const [glassBackground, setGlassBackground] = useState<boolean>(() => {
    return localStorage.getItem('second_brain_glass_background') === 'true';
  });
  const [glassOpacity, setGlassOpacity] = useState<number>(() => {
    const saved = localStorage.getItem('second_brain_glass_opacity');
    return saved !== null ? Number(saved) : 0.18;
  });

  const handleGlassOpacityChange = (opacity: number) => {
    setGlassOpacity(opacity);
    localStorage.setItem('second_brain_glass_opacity', String(opacity));
  };
  /** Today screen stays focused on 'today'; Calendar now lives on its own tab. */
  const [taskRange, setTaskRange] = useState<TaskRange>('today');

  const handleTaskRangeChange = (range: TaskRange) => {
    setTaskRange(range);
    try {
      localStorage.setItem('box:tasks-range', range);
    } catch {
      /* Storage disabled: the choice simply stops remembering. */
    }
  };

  const [enableDaySections, setEnableDaySections] = useState<boolean>(() => {
    return localStorage.getItem('second_brain_enable_day_sections') === 'true';
  });

  const handleEnableDaySectionsChange = (enabled: boolean) => {
    setEnableDaySections(enabled);
    localStorage.setItem('second_brain_enable_day_sections', String(enabled));
  };

  const [tasks, setTasks] = useState<Task[]>([]);
  const [events, setEvents] = useState<EventItem[]>([]);
  const [pinnedTasks, setPinnedTasks] = useState<Task[]>([]);
  const [overdueTasks, setOverdueTasks] = useState<Task[]>([]);
  const [tagsMap, setTagsMap] = useState<Record<string, Tag>>({});
  const [_datesWithItems, setDatesWithItems] = useState<Set<string>>(new Set());
  const [searchOpen, setSearchOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsSection, setSettingsSection] = useState<SettingsSection>('main');
  const [quickCaptureOpen, setQuickCaptureOpen] = useState(false);
  const [focusSoundPickerRequest, setFocusSoundPickerRequest] = useState(0);
  const [quickCaptureInitialTab, setQuickCaptureInitialTab] = useState<'task' | 'note'>('task');
  const [quickCaptureRecurrence, setQuickCaptureRecurrence] = useState<string | null>(null);
  const [inlineAddSection, setInlineAddSection] = useState<TimeOfDay | null>(null);

  /**
   * Overlays are mounted on first use and then kept mounted, so their exit
   * animations still play while their code stays out of the boot bundle.
   */
  const [settingsMounted, setSettingsMounted] = useState(false);
  const [searchMounted, setSearchMounted] = useState(false);
  const [authMounted, setAuthMounted] = useState(false);

  useEffect(() => {
    if (settingsOpen) setSettingsMounted(true);
  }, [settingsOpen]);
  useEffect(() => {
    if (searchOpen) setSearchMounted(true);
  }, [searchOpen]);

  const [authModalOpen, setAuthModalOpen] = useState(false);

  useEffect(() => {
    if (authModalOpen) setAuthMounted(true);
  }, [authModalOpen]);

  // The account menu asks for these screens through events, the same way the
  // shell already asks for a new note.
  useEffect(() => {
    const openReview = () => {
      setReviewTab('report');
      setReviewOpen(true);
    };
    // Saving the assistant's key closes settings so its chat can open.
    const closeSettings = () => setSettingsOpen(false);
    window.addEventListener('box:open-review', openReview);
    window.addEventListener('box:close-settings', closeSettings);
    return () => {
      window.removeEventListener('box:open-review', openReview);
      window.removeEventListener('box:close-settings', closeSettings);
    };
  }, []);

  // Saturday is review day: the report opens itself once a week. It waits for
  // onboarding to finish so the two overlays never compete for the screen.
  useEffect(() => {
    if (!authReady || onboardingOpen) return;
    const timer = window.setTimeout(() => {
      if (!shouldPromptWeeklyReview()) return;
      markWeeklyReviewSeen();
      setReviewTab('week');
      setReviewOpen(true);
    }, 1400);
    return () => window.clearTimeout(timer);
  }, [authReady, onboardingOpen]);
  const [_syncState, setSyncState] = useState<SyncState>('idle');
  const [defaultBoxForAdd, setDefaultBoxForAdd] = useState<string | null>(null);
  const [quickCaptureTimeOfDay, setQuickCaptureTimeOfDay] = useState<TimeOfDay | undefined>(undefined);
  const [newlyAddedTaskId, setNewlyAddedTaskId] = useState<string | null>(null);
  const [calendarRefreshKey, setCalendarRefreshKey] = useState<number>(0);
  // Bumped on every day reload, so screens that keep their own task copy
  // (the today insight and the inbox) stay in step with the day stream.
  const [dayDataVersion, setDayDataVersion] = useState<number>(0);

  // Always-current date key, so deferred (idle) work never reads a stale value.
  const selectedDateKeyRef = useRef(selectedDateKey);
  useEffect(() => {
    selectedDateKeyRef.current = selectedDateKey;
  }, [selectedDateKey]);

  // Daily Tasks Target state (Karma / Goal celebration)
  const [dailyTaskGoal, setDailyTaskGoal] = useState<number>(() => {
    const saved = localStorage.getItem('second_brain_daily_task_goal');
    return saved !== null ? Math.max(1, parseInt(saved, 10) || 5) : 5;
  });
  const dailyTaskGoalRef = useRef(dailyTaskGoal);
  useEffect(() => {
    dailyTaskGoalRef.current = dailyTaskGoal;
  }, [dailyTaskGoal]);

  const handleDailyTaskGoalChange = (newGoal: number) => {
    const validGoal = Math.max(1, newGoal);
    setDailyTaskGoal(validGoal);
    localStorage.setItem('second_brain_daily_task_goal', String(validGoal));
  };

  const [todayDoneCount, setTodayDoneCount] = useState<number>(0);
  const [celebrationCoords, setCelebrationCoords] = useState<{ x: number; y: number } | null>(null);
  const goalPillRef = useRef<HTMLParagraphElement | null>(null);
  const isInitialLoadRef = useRef(true);
  const [isInitialLoading, setIsInitialLoading] = useState(true);

  // Listen to cloud sync state
  useEffect(() => {
    return syncManager.subscribe((state) => {
      setSyncState(state);
    });
  }, []);

  // Apply active theme & appearance (surface mode, accent, depth, text scale) on mount and change
  useEffect(() => {
    applyTheme(theme);
    applyAppearance(getStoredAppearance());
  }, [theme]);

  const handleThemeChange = (newTheme: ThemeId) => {
    setTheme(newTheme);
    applyTheme(newTheme);
    applyAppearance(getStoredAppearance());
  };

  // Wallpaper change with persistence
  const handleWallpaperChange = (wpId: string) => {
    setWallpaper(wpId);
    localStorage.setItem('second_brain_wallpaper', wpId.startsWith('custom-image') ? 'custom-image' : wpId);
  };

  // Glass background toggle with persistence
  const handleGlassBackgroundChange = (enabled: boolean) => {
    setGlassBackground(enabled);
    localStorage.setItem('second_brain_glass_background', String(enabled));
  };

  // Desktop window position state with persistence ('right' | 'center' | 'left')
  const [desktopPosition, setDesktopPosition] = useState<'right' | 'center' | 'left'>(() => {
    return (localStorage.getItem('second_brain_desktop_position') as 'right' | 'center' | 'left') || 'center';
  });

  const handleDesktopPositionChange = (pos: 'right' | 'center' | 'left') => {
    setDesktopPosition(pos);
    localStorage.setItem('second_brain_desktop_position', pos);
  };

  // Global keyboard shortcuts (supports both English and Persian layouts)
  useEffect(() => {
    const handleGlobalKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isInput =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable ||
          Boolean(target.closest?.('[contenteditable="true"]')));

      // Settings: Ctrl/Cmd + comma, the desktop convention.
      if ((e.ctrlKey || e.metaKey) && e.key === ',') {
        e.preventDefault();
        setSettingsSection('main');
        setSettingsOpen(true);
        return;
      }

      // 1. Search shortcut: Ctrl+P / Cmd+P / Persian Ctrl+ح (supports English and Persian layout)
      if (
        (e.ctrlKey || e.metaKey) &&
        (e.code === 'KeyP' ||
          e.key === 'p' ||
          e.key === 'P' ||
          e.key === 'ح' ||
          e.code === 'KeyK' ||
          e.key === 'k' ||
          e.key === 'K' ||
          e.key === 'ن')
      ) {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
        return;
      }

      // If user is inside an input field, do not trigger single-key navigation shortcuts
      if (isInput) return;

      // 2. Add Task shortcut: T or Persian 'ف' (KeyT)
      if (
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey &&
        (e.key === 't' || e.key === 'T' || e.key === 'ف' || e.code === 'KeyT')
      ) {
        if (!quickCaptureOpen && !searchOpen) {
          e.preventDefault();
          setQuickCaptureInitialTab('task');
          if (activeTab === 'day') {
            setInlineAddSection('anytime');
          } else if (activeTab === 'calendar') {
            window.dispatchEvent(new Event('box:calendar-inline-add'));
          } else {
            setQuickCaptureOpen(true);
          }
        }
      }

      // 3. New item menu shortcut: N or Persian 'د' (KeyN)
      if (
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey &&
        (e.key === 'n' || e.key === 'N' || e.key === 'د' || e.code === 'KeyN')
      ) {
        if (!quickCaptureOpen && !searchOpen) {
          e.preventDefault();
          window.dispatchEvent(new Event('box:open-new-menu'));
        }
      }

      // 4. New item menu on '/': the sidebar opens task/note choices.
      if (
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey &&
        (e.key === '/' || e.key === 'م' || e.code === 'Slash')
      ) {
        if (!quickCaptureOpen && !searchOpen) {
          e.preventDefault();
          window.dispatchEvent(new Event('box:open-new-menu'));
        }
      }
    };

    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => window.removeEventListener('keydown', handleGlobalKeyDown);
  }, [quickCaptureOpen, searchOpen, activeTab]);

  // Dismiss the inline composer when the date or the active tab changes.
  useEffect(() => {
    setInlineAddSection(null);
  }, [displayedDateKey, activeTab]);

  // When the capture modal opens, the inline row should hide so we don't have
  // two composers at once.
  useEffect(() => {
    if (quickCaptureOpen) setInlineAddSection(null);
  }, [quickCaptureOpen]);


  // High-performance parallelized fetch for day data (only 4 consolidated IndexedDB queries)
  const fetchDayData = useCallback(async (targetDateKey: string) => {
    try {
      const [allTags, allTasksList, allEventsList, allNotes] =
        await Promise.all([
          tagRepo.listAll(),
          taskRepo.list(),
          eventRepo.list(),
          noteRepo.list(),
        ]);

      const tMap: Record<string, Tag> = {};
      allTags.forEach((t) => (tMap[t.id] = t));

      const normTarget = extractDateOnly(targetDateKey);
      const realTodayKey = getTodayJalaliKey();
      const overdueCutoff = normTarget < realTodayKey ? normTarget : realTodayKey;

      // In-memory filtering instead of hitting IndexedDB multiple times
      const dayEvents = allEventsList.filter((e) => extractDateOnly(e.start_at) === normTarget);

      const overdue: Task[] = [];
      const pinnedT: Task[] = [];

      allTasksList.forEach((t) => {
        if (t.status === 'dropped') return;
        if (t.pinned) pinnedT.push(t);

        const isRecurring = Boolean(t.recurrence_rule && t.recurrence_rule !== 'none');
        if (!isRecurring && t.due_date) {
          const taskDate = extractDateOnly(t.due_date);
          const isDone = t.status === 'done';

          if (taskDate && !isDone && taskDate < overdueCutoff) overdue.push(t);
        }
      });

      overdue.sort((a, b) => {
        const pA = a.priority || 0;
        const pB = b.priority || 0;
        if (pA !== pB) return pB - pA;
        const dateA = extractDateOnly(a.due_date || '');
        const dateB = extractDateOnly(b.due_date || '');
        const dateCmp = dateB.localeCompare(dateA);
        if (dateCmp !== 0) return dateCmp;
        return (new Date(b.created_at || 0).getTime() || 0) - (new Date(a.created_at || 0).getTime() || 0);
      });

      const dayTasks = allTasksList
        .filter(
          (t) => isTaskOccurringOnDate(t, targetDateKey) && t.status !== 'dropped' && !t.pinned
        )
        .map((t) => {
          if (t.recurrence_rule && t.recurrence_rule !== 'none') {
            const isDoneOnDate = (t.done_dates || []).map(extractDateOnly).includes(normTarget);
            return {
              ...t,
              status: isDoneOnDate ? ('done' as const) : ('open' as const),
            };
          }
          return t;
        });

      // Pre-compute window date strings ONCE instead of re-computing inside every task iteration
      const recurringTasks = allTasksList.filter(
        (t) => t.status !== 'dropped' && t.recurrence_rule && t.recurrence_rule !== 'none'
      );
      const dSet = new Set<string>();

      if (recurringTasks.length > 0) {
        const offsetDates: string[] = [];
        for (let offset = -30; offset <= 45; offset++) {
          offsetDates.push(addJalaliDays(targetDateKey, offset));
        }
        for (const t of recurringTasks) {
          for (const dateStr of offsetDates) {
            if (isTaskOccurringOnDate(t, dateStr)) {
              dSet.add(dateStr);
            }
          }
        }
      }

      allTasksList.forEach((t) => {
        if (t.status === 'dropped' || (t.recurrence_rule && t.recurrence_rule !== 'none')) return;
        const dp = extractDateOnly(t.due_date);
        if (dp) dSet.add(dp);
      });
      allNotes.forEach((n) => {
        if (n.date_key) dSet.add(extractDateOnly(n.date_key));
        else if (n.created_at) {
          try {
            dSet.add(formatJalaliKey(getJalaliDate(new Date(n.created_at))));
          } catch {}
        }
      });
      allEventsList.forEach((e) => {
        const ep = extractDateOnly(e.start_at);
        if (ep) dSet.add(ep);
      });

      // Count all tasks marked done today (regardless of due date or overdue status)
      const todayISO = new Date().toISOString().slice(0, 10);
      const doneToday = allTasksList.filter(
        (t) => t.status === 'done' && t.updated_at && t.updated_at.slice(0, 10) === todayISO
      ).length;

      const celebrationStorageKey = `daily_goal_celebrated_${todayISO}`;
      const alreadyCelebratedToday = localStorage.getItem(celebrationStorageKey) === 'true';

      setTodayDoneCount((prev) => {
        // Only trigger celebratory burst if this is NOT initial mount AND user crossed the daily task threshold AND hasn't celebrated today yet
        const targetGoal = dailyTaskGoalRef.current;
        if (!isInitialLoadRef.current && prev < targetGoal && doneToday >= targetGoal && !alreadyCelebratedToday) {
          localStorage.setItem(celebrationStorageKey, 'true');
          if (goalPillRef.current) {
            const rect = goalPillRef.current.getBoundingClientRect();
            setCelebrationCoords({ x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 });
          } else {
            setCelebrationCoords({ x: 80, y: 50 });
          }
        }
        return doneToday;
      });

      isInitialLoadRef.current = false;

      // Batch all updates together with displayedDateKey
      setTagsMap(tMap);
      setTasks(dayTasks);
      setEvents(dayEvents);
      setPinnedTasks(pinnedT);
      setDatesWithItems(dSet);
      setOverdueTasks(overdue);
      setDisplayedDateKey(targetDateKey);

      // Sync summary to native Android home screen widget
      const openDayTasks = dayTasks.filter((t) => t.status === 'open');
      syncWidgetData({
        todayTaskCount: openDayTasks.length,
        doneTaskCount: doneToday,
        nextTaskTitle: openDayTasks[0]?.title || (dayTasks.length > 0 ? 'همه کارهای امروز انجام شد ✨' : 'کاری برای امروز ثبت نشده'),
      });
      setIsInitialLoading(false);
      setDayDataVersion((version) => version + 1);
    } catch (err) {
      console.error('Failed loading day data:', err);
      setIsInitialLoading(false);
    }
  }, []);

  const loadDayData = useCallback(async () => {
    await fetchDayData(selectedDateKey);
  }, [fetchDayData, selectedDateKey]);

  useEffect(() => {
    if (activeTab === 'day') {
      fetchDayData(selectedDateKey);
    }
  }, [activeTab, selectedDateKey, fetchDayData]);

  // Auto-refresh when cloud sync updates local database in background or via Realtime
  useEffect(() => {
    return syncManager.onDataChange(() => {
      fetchDayData(selectedDateKey);
    });
  }, [fetchDayData, selectedDateKey]);

  // The assistant and MCP clients write through the repositories, so their
  // changes announce themselves here instead of waiting for a reload.
  useEffect(() => {
    const refresh = () => {
      fetchDayData(selectedDateKey);
    };
    window.addEventListener(DATA_CHANGED_EVENT, refresh);
    return () => window.removeEventListener(DATA_CHANGED_EVENT, refresh);
  }, [fetchDayData, selectedDateKey]);

  // The desktop shell hosts the MCP server; the tools live down here, so this
  // bridge has to stay up for the whole session.
  useEffect(() => startMcpBridge(), []);

  // Seeding and the first-run tour only run once the data has an owner.
  const lockedRef = useRef(locked);
  useEffect(() => {
    lockedRef.current = locked;
  }, [locked]);

  useEffect(() => {
    if (locked) return;
    try {
      if (localStorage.getItem(ONBOARDING_DONE_KEY) === 'true') return;
    } catch {
      return;
    }
    const timer = window.setTimeout(() => setOnboardingOpen(true), 900);
    return () => window.clearTimeout(timer);
  }, [locked]);

  // One-off demo bootstrap + maintenance. This used to run *before* the first
  // database read and awaited a Supabase auth round-trip, which is why a cold
  // start showed a loading state for seconds. It now runs only when idle.
  useEffect(() => {
    runWhenIdle(async () => {
      if (lockedRef.current) return;
      try {
        const changed = await checkAndSeedOnboarding();
        // Only re-read when the bootstrap actually touched the database.
        if (changed) fetchDayData(selectedDateKeyRef.current);
      } catch (err) {
        console.warn('Deferred bootstrap failed:', err);
      }
    }, 2000);
  }, [fetchDayData]);

  // Migrate task to current selected date
  const handleMigrateTask = async (taskId: string, targetDate?: string) => {
    const destinationDate = targetDate || selectedDateKey;
    await taskRepo.migrate(taskId, destinationDate);
    loadDayData();
  };

  const handleItemCreated = async (createdId?: string) => {
    if (createdId) {
      setNewlyAddedTaskId(createdId);
      setTimeout(() => {
        setNewlyAddedTaskId((prev) => (prev === createdId ? null : prev));
      }, 1500);
    }
    setCalendarRefreshKey((k) => k + 1);
    await loadDayData();
  };

  const profileBaseProps = {
    currentWallpaper: wallpaper,
    onWallpaperChange: handleWallpaperChange,
    currentTheme: theme,
    onThemeChange: handleThemeChange,
    glassBackground,
    onGlassBackgroundChange: handleGlassBackgroundChange,
    glassOpacity,
    onGlassOpacityChange: handleGlassOpacityChange,
    desktopPosition,
    onDesktopPositionChange: handleDesktopPositionChange,
    enableDaySections,
    onEnableDaySectionsChange: handleEnableDaySectionsChange,
    dailyTaskGoal,
    onDailyTaskGoalChange: handleDailyTaskGoalChange,
  };

  const handleOpenRecentTask = (task: Task) => {
    const dateKey = extractDateOnly(task.due_date || '');
    if (dateKey) setSelectedDateKey(dateKey);
    setActiveTab('day');
  };

  const openFocusView = useCallback(() => setActiveTab('focus'), [setActiveTab]);
  const openFocusSoundPicker = useCallback(() => {
    setActiveTab('focus');
    setFocusSoundPickerRequest((request) => request + 1);
  }, [setActiveTab]);
  const handleFocusSoundPickerHandled = useCallback(() => setFocusSoundPickerRequest(0), []);

  // A task chip in the assistant's chat is a real link: it lands on the day the
  // task belongs to and highlights it there.
  useEffect(() => {
    const openTask = (event: Event) => {
      const detail = (event as CustomEvent<{ id?: string }>).detail;
      if (!detail?.id) return;
      void taskRepo.getById(detail.id).then((task) => {
        if (!task) return;
        setNewlyAddedTaskId(task.id);
        window.setTimeout(() => {
          setNewlyAddedTaskId((previous) => (previous === task.id ? null : previous));
        }, 2200);
        const dateKey = extractDateOnly(task.due_date || '');
        if (dateKey) setSelectedDateKey(dateKey);
        setActiveTab('day');
      });
    };
    window.addEventListener('box:open-task', openTask);
    return () => window.removeEventListener('box:open-task', openTask);
  }, []);

  const calendarPane = (
    <div className="flex h-full min-h-0 w-full flex-1 flex-col overflow-hidden">
      <CalendarView
            selectedDateKey={selectedDateKey}
            enableDaySections={enableDaySections}
            refreshTrigger={calendarRefreshKey}
            onSelectDate={(newDate) => {
              setSelectedDateKey(newDate);
            }}
            onOpenAddForDate={(dateKey) => {
              setSelectedDateKey(dateKey);
              setQuickCaptureOpen(true);
            }}
            onExitCalendar={() => setActiveTab('day')}
        onTaskChanged={loadDayData}
      />
    </div>
  );

  const contentPane = (
    <div key={activeTab} className="tab-pane flex min-h-0 w-full flex-1 flex-col">
      {activeTab === 'calendar' ? (
        calendarPane
      ) : activeTab === 'upcoming' ? (
        <UpcomingView onDataChanged={loadDayData} />
      ) : activeTab === 'collections' ? (
        <CollectionsView />
      ) : activeTab === 'saved' ? (
        <SavedView
          onOpenNote={(note) => {
            window.dispatchEvent(new CustomEvent('box:open-note-peek', { detail: note }));
          }}
        />
      ) : activeTab === 'notebook' ? (
        <div className="mx-auto flex h-full min-h-0 w-full max-w-[1000px] flex-1 flex-col overflow-hidden">
          {route.section === 'tags' ? (
            <TagsView />
          ) : (
            <NotebookView />
          )}
        </div>
      ) : activeTab === 'focus' ? (
        <MobileScrollArea
          className="flex-1 min-h-0"
          contentClassName="mx-auto w-full max-w-[var(--content-max)] pb-0 pt-0 flex min-h-full flex-col"
        >
          <FocusView
            soundPickerRequest={focusSoundPickerRequest}
            onSoundPickerRequestHandled={handleFocusSoundPickerHandled}
          />
        </MobileScrollArea>
      ) : (
            <TasksView
              range={taskRange}
              onRangeChange={handleTaskRangeChange}
              selectedDateKey={selectedDateKey}
              onSelectDate={setSelectedDateKey}
              onOpenAdd={() => {
                setQuickCaptureInitialTab('task');
                setQuickCaptureRecurrence(null);
                setInlineAddSection('anytime');
              }}
              onOpenAddForHabit={() => {
                setQuickCaptureInitialTab('task');
                setQuickCaptureRecurrence('daily');
                setQuickCaptureOpen(true);
              }}
              onAddTaskForDate={(dateKey) => {
                setSelectedDateKey(dateKey);
                setQuickCaptureInitialTab('task');
                setQuickCaptureRecurrence(null);
                setQuickCaptureOpen(true);
              }}
              onTaskChanged={loadDayData}
              dataVersion={dayDataVersion}
              renderCalendar={(mode) => (
                <CalendarView
                  chromeless
                  mode={mode}
                  selectedDateKey={selectedDateKey}
                  enableDaySections={enableDaySections}
                  refreshTrigger={calendarRefreshKey}
                  onSelectDate={setSelectedDateKey}
                  onOpenAddForDate={(dateKey) => {
                    setSelectedDateKey(dateKey);
                    setQuickCaptureOpen(true);
                  }}
                  onExitCalendar={() => setActiveTab('day')}
                  onTaskChanged={loadDayData}
                />
              )}
              todayContent={
                <div
                  key={displayedDateKey}
                  className="w-full flex-1 flex flex-col day-pane-enter"
                >
              {/* The tasks screen owns the title, the month strip and the
                  insight; the day keeps its quote and its stream. */}
              <div className="w-full px-4 pt-4 sm:px-5 sm:pt-5">
                <div className="flex items-center gap-3">
                  <p
                    ref={goalPillRef}
                    className="min-w-0 flex-1 text-[12.5px] leading-6 text-subtle"
                  >
                    {getDailyQuote(displayedDateKey)}
                  </p>
                  <JournalButton
                    dateKey={displayedDateKey}
                    tasks={tasks}
                    overdueTasks={overdueTasks}
                  />
                </div>
              </div>

              <div className="w-full px-4 pb-24 pt-3 sm:px-5">
                  {/* Stream Content Area */}
                  <div className="w-full flex-1 pt-1">
                    {/* Pinned Items Section (سنجاق شده) — always topmost */}
                    {pinnedTasks.length > 0 && (
                      <PinnedSection
                        pinnedTasks={pinnedTasks}
                        pinnedNotes={[]}
                        tagsMap={tagsMap}
                        currentDateKey={displayedDateKey}
                        onStatusChanged={loadDayData}
                      />
                    )}

                    {/* Day stream */}
                    <DayStream
                      key={displayedDateKey}
                      selectedDateKey={displayedDateKey}
                      tasks={tasks}
                      notes={[]}
                      events={events}
                      tagsMap={tagsMap}
                      onStatusChanged={loadDayData}
                      onMigrateTask={handleMigrateTask}
                      onGoToToday={() => setSelectedDateKey(getTodayJalaliKey())}
                      onOpenAdd={(tod) => {
                        setQuickCaptureInitialTab('task');
                        setQuickCaptureTimeOfDay(tod || 'anytime');
                        setQuickCaptureOpen(true);
                      }}
                      inlineAddSection={inlineAddSection}
                      onOpenInlineAdd={setInlineAddSection}
                      onCloseInlineAdd={() => setInlineAddSection(null)}
                      newlyAddedTaskId={newlyAddedTaskId}
                      isLoading={isInitialLoading}
                      todayDoneCount={todayDoneCount}
                      dailyTaskGoal={dailyTaskGoal}
                      enableDaySections={enableDaySections}
                      goalPillRef={goalPillRef}
                    />
                  </div>
              </div>
            </div>
                }
              />
      )}
    </div>
  );

  if (!authReady) {
    return (
      <div className="flex min-h-dvh w-full items-center justify-center bg-background">
        <img
          src="/Boxs/Box 2.png"
          alt=""
          className="size-12 animate-pulse rounded-2xl object-contain opacity-70"
        />
      </div>
    );
  }

  if (requiresSignIn) {
    return (
      <>
        <AuthWall onSignIn={() => setAuthModalOpen(true)} />
        <Suspense fallback={null}>
          {authMounted && (
            <LoginModal isOpen={authModalOpen} onClose={() => setAuthModalOpen(false)} />
          )}
        </Suspense>
      </>
    );
  }

  return (
    <NotebookProvider>
      <AppShell
        activeTab={activeTab}
        onTabChange={setActiveTab}
        canGoBack={canGoBack}
        canGoForward={canGoForward}
        onBack={goBack}
        onForward={goForward}
        onOpenAdd={() => {
          setQuickCaptureInitialTab('task');
          if (activeTab === 'day' && taskRange === 'today') setInlineAddSection('anytime');
          else setQuickCaptureOpen(true);
        }}
        onOpenAddForDate={(dateKey) => {
          setSelectedDateKey(dateKey);
          setQuickCaptureInitialTab('task');
          setQuickCaptureRecurrence(null);
          setQuickCaptureOpen(true);
        }}
        onOpenNote={() => {
          window.dispatchEvent(new Event('box:new-note'));
        }}
        onOpenSearch={() => setSearchOpen(true)}
        onOpenSettings={(section = 'main') => {
          setSettingsSection(section);
          setSettingsOpen(true);
        }}
        onOpenAuth={() => setAuthModalOpen(true)}
        onOpenTask={handleOpenRecentTask}
        selectedDateKey={selectedDateKey}
        onSelectDate={(dateKey) => {
          setSelectedDateKey(dateKey);
        }}
        onOpenAllTasks={() => {
          handleTaskRangeChange('all');
          setActiveTab('day');
        }}
        onOpenFullCalendar={() => setActiveTab('calendar')}
        onDataChanged={loadDayData}
        dataVersion={dayDataVersion}
      >
        <Suspense fallback={null}>{contentPane}</Suspense>
      </AppShell>

      {/* Floating dynamic toast notification */}
      <ToastContainer />

      {/* Floating assistant mascot at the bottom corner of the main container beside the sidebar */}
      <AssistantDock hidden={settingsOpen} />

      {/* A running focus session follows the user into every other section. */}
      <FocusMiniBar hidden={activeTab === 'focus'} onOpen={openFocusView} />

      {/* Starts sessions requested from task cards and jumps to the focus view. */}
      <FocusTaskListener onNavigate={openFocusView} />

      {/* Windows taskbar thumbnail controls and the small focus clock. */}
      <FocusDesktopListener
        onNavigate={openFocusView}
        onOpenSoundPicker={openFocusSoundPicker}
      />

      <GlobalNoteEditor />

      {/* Settings is a focused window; the legacy side panel is no longer rendered. */}
      <Suspense fallback={null}>
        {settingsMounted && (
          <SettingsDialog
            {...profileBaseProps}
            initialSection={settingsSection}
            open={settingsOpen}
            onOpenChange={setSettingsOpen}
            onOpenAuthModal={() => {
              setSettingsOpen(false);
              setAuthModalOpen(true);
            }}
            onOpenSearch={() => {
              setSettingsOpen(false);
              setSearchOpen(true);
            }}
          />
        )}
      </Suspense>

      {/* Supabase Login / Auth Modal */}
      <Suspense fallback={null}>
        {authMounted && (
          <LoginModal
            isOpen={authModalOpen}
            onClose={() => setAuthModalOpen(false)}
          />
        )}
      </Suspense>

      {/* Quick Capture Modal */}
      <QuickCaptureInput
        currentSelectedDateKey={selectedDateKey}
        onItemCreated={handleItemCreated}
        isOpen={quickCaptureOpen}
        onClose={() => {
          setQuickCaptureOpen(false);
          setDefaultBoxForAdd(null);
          setQuickCaptureTimeOfDay(undefined);
          setQuickCaptureRecurrence(null);
        }}
        onOpen={() => setQuickCaptureOpen(true)}
        defaultBoxId={defaultBoxForAdd}
        initialTimeOfDay={quickCaptureTimeOfDay}
        initialTab={quickCaptureInitialTab}
        initialRecurrenceRule={quickCaptureRecurrence}
      />

      {/* Search Modal */}
      <Suspense fallback={null}>
        {searchMounted && (
          <SearchModal
            isOpen={searchOpen}
            onClose={() => setSearchOpen(false)}
            onSelectDate={(date) => {
              setSelectedDateKey(date);
              setActiveTab('day');
            }}
          />
        )}
      </Suspense>

      {/* Celebration particle burst when reaching 5 daily tasks */}
      {celebrationCoords && (
        <DailyGoalCelebration
          originX={celebrationCoords.x}
          originY={celebrationCoords.y}
          theme={theme}
          onComplete={() => setCelebrationCoords(null)}
        />
      )}
      {reviewOpen && (
        <Suspense fallback={null}>
          <ReviewView
            open={reviewOpen}
            startTab={reviewTab}
            onClose={() => setReviewOpen(false)}
          />
        </Suspense>
      )}

      <OnboardingDialog
        open={onboardingOpen}
        dailyGoal={dailyTaskGoal}
        onDailyGoalChange={handleDailyTaskGoalChange}
        theme={theme}
        onThemeChange={handleThemeChange}
        daySections={enableDaySections}
        onDaySectionsChange={handleEnableDaySectionsChange}
        onClose={() => {
          try {
            localStorage.setItem(ONBOARDING_DONE_KEY, 'true');
          } catch {}
          setOnboardingOpen(false);
        }}
      />
    </NotebookProvider>
  );
}

export default App;
