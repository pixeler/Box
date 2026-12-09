import React, { createContext, useContext, useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { focusSessionRepo } from '@/repositories';
import type { FocusSession } from '@/types/models';
import { getTodayJalaliKey, toPersianDigits } from '@/lib/jalali';
import { playFocusFinishSound, playFocusStartSound } from '@/lib/sound';
import { notifyFocus, setTaskbarTimerBadge } from '@/lib/focusDesktop';
import { desktop } from '@/lib/desktop';
import { AmbientAudioEngine } from '@/lib/ambientAudio';
import {
  describeAmbientSelection,
  isAmbientSoundId,
  sanitizeAmbientOptions,
  type AmbientOptions,
  type AmbientSoundId,
} from './ambientSounds';
import { NotificationService } from '@/lib/notifications';
import { triggerHaptic } from '@/lib/capacitor';
import { syncWidgetData } from '@/lib/widget';
import { toast } from '@/lib/toast';

export type TimerState = 'idle' | 'running' | 'paused' | 'completed';

interface FocusTimerContextValue {
  durationMinutes: number;
  remainingSeconds: number;
  timerState: TimerState;
  selectedTaskId: string | null;
  selectedTaskTitle: string | null;
  activeSessionStartMinute: number | null;
  todayFocusSessions: FocusSession[];
  recentSessions: FocusSession[];
  elapsedMinutes: number;
  remainingMinutes: number;
  // Ambient sound
  activeSoundId: AmbientSoundId | null;
  soundOptions: AmbientOptions;
  soundVolume: number;
  soundEnabled: boolean;
  isSoundPlaying: boolean;
  selectSound: (id: AmbientSoundId) => void;
  clearSound: () => void;
  setSoundOption: (patch: Partial<AmbientOptions>) => void;
  setSoundVolume: (volume: number) => void;
  toggleSoundPlay: () => void;
  // Timer actions
  setDurationMinutes: (mins: number) => void;
  setRemainingSeconds: (secs: number) => void;
  selectTask: (task: { id: string; title: string } | null) => void;
  /** Selects a task and starts a session on it in one step (task card timer). */
  startFocusTask: (task: { id: string; title: string; minutes?: number }) => Promise<void>;
  loadRecentSessions: () => Promise<void>;
  handleStart: () => void;
  handlePauseResume: () => void;
  handleAddOneMinute: () => void;
  handleStopReset: () => void;
  loadTodayFocusSessions: () => Promise<void>;
}

const FocusTimerContext = createContext<FocusTimerContextValue | null>(null);

const STORAGE_KEY = 'second_brain_focus_timer';
const SOUND_STORAGE_KEY = 'second_brain_focus_sound';
const SOUND_OPTIONS_STORAGE_KEY = 'second_brain_focus_sound_options';
const LEGACY_SOUNDS_KEY = 'second_brain_focus_sounds';
const SOUND_VOLUME_STORAGE_KEY = 'second_brain_focus_volume';

const readStoredSound = (): AmbientSoundId | null => {
  try {
    const raw = localStorage.getItem(SOUND_STORAGE_KEY);
    if (isAmbientSoundId(raw)) return raw;

    // Migrate the old multi-layer choice to its first layer.
    const legacy = JSON.parse(localStorage.getItem(LEGACY_SOUNDS_KEY) || '[]');
    if (Array.isArray(legacy)) {
      const first = legacy.find(isAmbientSoundId);
      if (first) return first;
    }
  } catch {
    /* Storage is optional. */
  }
  return null;
};

const readStoredOptions = (): AmbientOptions => {
  try {
    return sanitizeAmbientOptions(
      JSON.parse(localStorage.getItem(SOUND_OPTIONS_STORAGE_KEY) || '{}')
    );
  } catch {
    return sanitizeAmbientOptions(null);
  }
};

const readStoredVolume = (): number => {
  try {
    const raw = localStorage.getItem(SOUND_VOLUME_STORAGE_KEY);
    if (raw === null) return 0.5;
    const value = Number(raw);
    if (Number.isFinite(value)) return Math.min(1, Math.max(0, value));
  } catch {
    /* Storage is optional. */
  }
  return 0.5;
};

export const FocusTimerProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const todayDateKey = useMemo(() => getTodayJalaliKey(), []);

  // Initialize state from localStorage if available
  const [durationMinutes, setDurationMinutes] = useState<number>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed.durationMinutes) return parsed.durationMinutes;
      }
    } catch {}
    return 30;
  });

  const [remainingSeconds, setRemainingSeconds] = useState<number>(30 * 60);
  const [timerState, setTimerState] = useState<TimerState>('idle');
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [selectedTaskTitle, setSelectedTaskTitle] = useState<string | null>(null);
  const [activeSessionStartMinute, setActiveSessionStartMinute] = useState<number | null>(null);
  const activeSessionStartTimeRef = useRef<Date | null>(null);
  const targetEndTimeRef = useRef<number | null>(null);

  const [todayFocusSessions, setTodayFocusSessions] = useState<FocusSession[]>([]);
  const [recentSessions, setRecentSessions] = useState<FocusSession[]>([]);

  // The sound engine lives above the views, so a session keeps its soundscape
  // when the user moves between tabs.
  const [activeSoundId, setActiveSoundId] = useState<AmbientSoundId | null>(readStoredSound);
  const [soundOptions, setSoundOptions] = useState<AmbientOptions>(readStoredOptions);
  const [soundVolume, setSoundVolumeState] = useState<number>(readStoredVolume);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);
  const [isSoundPlaying, setIsSoundPlaying] = useState<boolean>(false);
  const audioEngineRef = useRef<AmbientAudioEngine | null>(null);

  useEffect(() => {
    const engine = new AmbientAudioEngine();
    engine.setVolume(readStoredVolume());
    audioEngineRef.current = engine;
    return () => {
      engine.dispose();
      audioEngineRef.current = null;
    };
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(SOUND_STORAGE_KEY, activeSoundId ?? '');
      localStorage.setItem(SOUND_OPTIONS_STORAGE_KEY, JSON.stringify(soundOptions));
      localStorage.removeItem(LEGACY_SOUNDS_KEY);
    } catch {
      /* Storage is optional. */
    }
  }, [activeSoundId, soundOptions]);

  useEffect(() => {
    audioEngineRef.current?.setVolume(soundVolume);
    try {
      localStorage.setItem(SOUND_VOLUME_STORAGE_KEY, String(soundVolume));
    } catch {
      /* Storage is optional. */
    }
  }, [soundVolume]);

  // The Windows shell paints a small always-on-top focus clock and the taskbar
  // hover toolbar from this snapshot. In the web build the bridge is absent.
  useEffect(() => {
    desktop?.setFocusHud?.({
      visible: timerState === 'running' || timerState === 'paused',
      timerState,
      remainingSeconds,
      durationSeconds: Math.max(1, durationMinutes * 60),
      taskTitle: selectedTaskTitle?.trim() || 'تمرکز آزاد',
      soundLabel: activeSoundId
        ? describeAmbientSelection(activeSoundId, soundOptions)
        : 'بدون صدا',
      hasSound: activeSoundId !== null,
      isSoundPlaying,
    });
  }, [
    timerState,
    remainingSeconds,
    durationMinutes,
    selectedTaskTitle,
    activeSoundId,
    soundOptions,
    isSoundPlaying,
  ]);

  const playSound = useCallback(
    async (id: AmbientSoundId | null, options: AmbientOptions) => {
      const engine = audioEngineRef.current;
      if (!engine || !soundEnabled || !id) {
        setIsSoundPlaying(false);
        return;
      }
      const started = await engine.play(id, options);
      setIsSoundPlaying(started);
    },
    [soundEnabled]
  );

  const pauseSounds = useCallback(() => {
    audioEngineRef.current?.pause();
    setIsSoundPlaying(false);
  }, []);

  /**
   * The timer is the source of truth for playback: running means the selected
   * sound plays, paused/completed/idle means silence. Option changes are applied
   * live while the session keeps running.
   */
  useEffect(() => {
    const engine = audioEngineRef.current;
    if (!engine) return;

    if (timerState === 'running' && soundEnabled && activeSoundId) {
      let cancelled = false;
      void engine.sync(activeSoundId, soundOptions).then((started) => {
        if (!cancelled) setIsSoundPlaying(started);
      });
      return () => {
        cancelled = true;
      };
    }

    engine.pause();
    setIsSoundPlaying(false);
  }, [timerState, soundEnabled, activeSoundId, soundOptions]);

  const selectSound = useCallback(
    (id: AmbientSoundId) => {
      setActiveSoundId(id);
      setSoundEnabled(true);
      if (timerState === 'running') {
        void audioEngineRef.current?.play(id, soundOptions).then(setIsSoundPlaying);
      }
    },
    [timerState, soundOptions]
  );

  const clearSound = useCallback(() => {
    setActiveSoundId(null);
    setSoundEnabled(true);
    pauseSounds();
  }, [pauseSounds]);

  const setSoundOption = useCallback((patch: Partial<AmbientOptions>) => {
    setSoundOptions((current) => sanitizeAmbientOptions({ ...current, ...patch }));
    setSoundEnabled(true);
  }, []);

  const setSoundVolume = useCallback((volume: number) => {
    setSoundVolumeState(Math.min(1, Math.max(0, volume)));
  }, []);

  const toggleSoundPlay = useCallback(() => {
    if (isSoundPlaying) {
      setSoundEnabled(false);
      pauseSounds();
      return;
    }
    if (timerState !== 'running') {
      toast.show('برای پخش صدا، تمرکز را ادامه بده');
      return;
    }
    if (!activeSoundId) {
      toast.show('اول یک صدای تمرکز انتخاب کن');
      return;
    }
    setSoundEnabled(true);
    void audioEngineRef.current?.play(activeSoundId, soundOptions).then(setIsSoundPlaying);
  }, [isSoundPlaying, activeSoundId, soundOptions, pauseSounds, timerState]);

  // Load today's focus sessions
  const loadTodayFocusSessions = useCallback(async () => {
    try {
      const sessions = await focusSessionRepo.listByDate(todayDateKey);
      setTodayFocusSessions(sessions);
      const focusMinutes = sessions.reduce((sum, s) => sum + (s.duration_minutes || 0), 0);
      syncWidgetData({ focusMinutesToday: focusMinutes });
    } catch (err) {
      console.error('Failed to load focus sessions:', err);
    }
  }, [todayDateKey]);

  const loadRecentSessions = useCallback(async () => {
    try {
      setRecentSessions(await focusSessionRepo.list());
    } catch (err) {
      console.error('Failed to load focus history:', err);
    }
  }, []);

  useEffect(() => {
    loadTodayFocusSessions();
    loadRecentSessions();
  }, [loadTodayFocusSessions, loadRecentSessions]);

  // Save completed/stopped session
  const saveSession = useCallback(
    async (completed: boolean, elapsedSecs: number) => {
      if (!activeSessionStartTimeRef.current) return;
      const startTime = activeSessionStartTimeRef.current;
      const endTime = new Date();

      const elapsedMins = Math.max(1, Math.round(elapsedSecs / 60));

      const formatHM = (d: Date) => {
        const h = d.getHours();
        const m = d.getMinutes();
        return `${toPersianDigits(h)}:${toPersianDigits(String(m).padStart(2, '0'))}`;
      };

      try {
        await focusSessionRepo.create({
          task_id: selectedTaskId,
          task_title: selectedTaskTitle || (selectedTaskId ? 'تمرکز روی کار' : 'تمرکز آزاد'),
          // The day the session actually ends on, not the day the provider mounted.
          date_key: getTodayJalaliKey(),
          start_at: formatHM(startTime),
          end_at: formatHM(endTime),
          duration_minutes: elapsedMins,
          completed,
        });
        await Promise.all([loadTodayFocusSessions(), loadRecentSessions()]);
      } catch (err) {
        console.error('Failed to save focus session:', err);
      } finally {
        activeSessionStartTimeRef.current = null;
        targetEndTimeRef.current = null;
        setActiveSessionStartMinute(null);
        localStorage.removeItem(STORAGE_KEY);
      }
    },
    [selectedTaskId, selectedTaskTitle, loadTodayFocusSessions, loadRecentSessions]
  );

  // Restore active timer from localStorage on mount
  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (!saved) return;
      const data = JSON.parse(saved);

      if (data.timerState === 'running' && data.targetEndTime) {
        const now = Date.now();
        const left = Math.max(0, Math.ceil((data.targetEndTime - now) / 1000));
        if (left > 0) {
          setDurationMinutes(data.durationMinutes || 30);
          setRemainingSeconds(left);
          setTimerState('running');
          setSelectedTaskId(data.selectedTaskId || null);
          setSelectedTaskTitle(data.selectedTaskTitle || null);
          setActiveSessionStartMinute(data.activeSessionStartMinute || null);
          activeSessionStartTimeRef.current = data.activeSessionStartTime
            ? new Date(data.activeSessionStartTime)
            : new Date();
          targetEndTimeRef.current = data.targetEndTime;
        } else {
          // Session expired while user was away
          setDurationMinutes(data.durationMinutes || 30);
          setRemainingSeconds(0);
          setTimerState('completed');
          localStorage.removeItem(STORAGE_KEY);
        }
      } else if (data.timerState === 'paused') {
        setDurationMinutes(data.durationMinutes || 30);
        setRemainingSeconds(data.remainingSeconds || 30 * 60);
        setTimerState('paused');
        setSelectedTaskId(data.selectedTaskId || null);
        setSelectedTaskTitle(data.selectedTaskTitle || null);
        setActiveSessionStartMinute(data.activeSessionStartMinute || null);
        if (data.activeSessionStartTime) {
          activeSessionStartTimeRef.current = new Date(data.activeSessionStartTime);
        }
      }
    } catch {}
  }, []);

  // Windows taskbar badge: remaining minutes while a session is live, cleared otherwise.
  useEffect(() => {
    if (timerState === 'running' || timerState === 'paused') {
      void setTaskbarTimerBadge(Math.ceil(remainingSeconds / 60));
    } else {
      void setTaskbarTimerBadge(null);
    }
  }, [timerState, remainingSeconds]);

  // Save active timer to localStorage whenever relevant state changes
  useEffect(() => {
    if (timerState === 'running' || timerState === 'paused') {
      const payload = {
        timerState,
        durationMinutes,
        remainingSeconds,
        targetEndTime: targetEndTimeRef.current,
        activeSessionStartMinute,
        activeSessionStartTime: activeSessionStartTimeRef.current?.toISOString(),
        selectedTaskId,
        selectedTaskTitle,
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } else if (timerState === 'idle' || timerState === 'completed') {
      localStorage.removeItem(STORAGE_KEY);
    }
  }, [
    timerState,
    durationMinutes,
    remainingSeconds,
    activeSessionStartMinute,
    selectedTaskId,
    selectedTaskTitle,
  ]);

  // Main countdown ticker based on physical timestamp (handles tab switching & window throttling)
  useEffect(() => {
    let interval: NodeJS.Timeout | null = null;

    if (timerState === 'running' && targetEndTimeRef.current) {
      const tick = () => {
        if (!targetEndTimeRef.current) return;
        const now = Date.now();
        const diffSecs = Math.ceil((targetEndTimeRef.current - now) / 1000);

        if (diffSecs <= 0) {
          setRemainingSeconds(0);
          setTimerState('completed');
          pauseSounds();
          playFocusFinishSound();
          triggerHaptic('heavy');
          toast.show('جلسه تمرکز کامل شد');
          // The in-app tick replaces the pre-scheduled notification.
          void NotificationService.cancelFocusCompletion();
          notifyFocus(
            'تمرکز تمام شد',
            selectedTaskTitle
              ? `جلسهٔ «${selectedTaskTitle}» ثبت شد.`
              : 'جلسهٔ تمرکز شما ثبت شد.',
            { sound: true }
          );
          saveSession(true, durationMinutes * 60);
        } else {
          setRemainingSeconds(diffSecs);
        }
      };

      // Tick immediately
      tick();
      interval = setInterval(tick, 500);

      // Handle visibility change (instantly update when user switches back to browser tab)
      const handleVisibilityChange = () => {
        if (!document.hidden && timerState === 'running') {
          tick();
        }
      };
      document.addEventListener('visibilitychange', handleVisibilityChange);
      window.addEventListener('focus', handleVisibilityChange);

      return () => {
        if (interval) clearInterval(interval);
        document.removeEventListener('visibilitychange', handleVisibilityChange);
        window.removeEventListener('focus', handleVisibilityChange);
      };
    }
  }, [timerState, durationMinutes, saveSession, selectedTaskTitle, pauseSounds]);

  // Controls
  const beginSession = useCallback(
    (minutes: number, taskTitle?: string | null) => {
      const runMinutes = Math.max(1, Math.round(minutes));
      const startDate = new Date();
      activeSessionStartTimeRef.current = startDate;
      setActiveSessionStartMinute(startDate.getHours() * 60 + startDate.getMinutes());

      setDurationMinutes(runMinutes);
      setRemainingSeconds(runMinutes * 60);
      targetEndTimeRef.current = Date.now() + runMinutes * 60 * 1000;
      setTimerState('running');

      // Start synchronously inside the click gesture so autoplay policies allow it.
      if (soundEnabled && activeSoundId) {
        void playSound(activeSoundId, soundOptions);
      }

      playFocusStartSound();
      notifyFocus(
        'تمرکز شروع شد',
        `${toPersianDigits(runMinutes)} دقیقه${taskTitle?.trim() ? ` · ${taskTitle.trim()}` : ''}`
      );

      // Trigger haptic feedback and schedule native notification
      triggerHaptic('medium');
      NotificationService.requestPermission().then((granted) => {
        if (granted) {
          NotificationService.scheduleFocusCompletion(runMinutes);
        }
      });
    },
    [activeSoundId, playSound, soundEnabled, soundOptions]
  );

  const handleStart = useCallback(() => {
    beginSession(durationMinutes, selectedTaskTitle);
  }, [beginSession, durationMinutes, selectedTaskTitle]);

  const selectTask = useCallback((task: { id: string; title: string } | null) => {
    setSelectedTaskId(task?.id ?? null);
    setSelectedTaskTitle(task?.title ?? null);
  }, []);

  const startFocusTask = useCallback(
    async (task: { id: string; title: string; minutes?: number }) => {
      // A running session must be banked before we point the timer at another task.
      if (activeSessionStartTimeRef.current) {
        const elapsed = durationMinutes * 60 - remainingSeconds;
        if (elapsed >= 45) await saveSession(false, elapsed);
      }
      setSelectedTaskId(task.id);
      setSelectedTaskTitle(task.title);
      beginSession(
        task.minutes && task.minutes > 0 ? task.minutes : durationMinutes,
        task.title
      );
    },
    [beginSession, durationMinutes, remainingSeconds, saveSession]
  );

  const handlePauseResume = useCallback(() => {
    triggerHaptic('light');
    if (timerState === 'running') {
      // Pause: focus is interrupted, so the soundscape stops with it.
      setTimerState('paused');
      targetEndTimeRef.current = null;
      NotificationService.cancelFocusCompletion();
      pauseSounds();
    } else if (timerState === 'paused') {
      // Resume: bring back the selected soundscape with the timer.
      targetEndTimeRef.current = Date.now() + remainingSeconds * 1000;
      setTimerState('running');
      NotificationService.scheduleFocusCompletion(Math.ceil(remainingSeconds / 60));
      if (soundEnabled && activeSoundId) {
        void playSound(activeSoundId, soundOptions);
      }
    }
  }, [
    timerState,
    remainingSeconds,
    pauseSounds,
    playSound,
    soundEnabled,
    activeSoundId,
    soundOptions,
  ]);

  const handleAddOneMinute = useCallback(() => {
    triggerHaptic('light');
    setRemainingSeconds((prev) => prev + 60);
    setDurationMinutes((prev) => prev + 1);
    if (targetEndTimeRef.current) {
      targetEndTimeRef.current += 60000;
      NotificationService.scheduleFocusCompletion(Math.ceil((remainingSeconds + 60) / 60));
    }
  }, [remainingSeconds]);

  const handleStopReset = useCallback(() => {
    triggerHaptic('light');
    NotificationService.cancelFocusCompletion();
    pauseSounds();
    if (activeSessionStartTimeRef.current) {
      const elapsed = durationMinutes * 60 - remainingSeconds;
      if (elapsed >= 45) {
        saveSession(false, elapsed);
      }
    }
    setTimerState('idle');
    setRemainingSeconds(durationMinutes * 60);
    activeSessionStartTimeRef.current = null;
    targetEndTimeRef.current = null;
    setActiveSessionStartMinute(null);
    localStorage.removeItem(STORAGE_KEY);
  }, [durationMinutes, remainingSeconds, saveSession, pauseSounds]);

  const elapsedMinutes = useMemo(() => {
    if (timerState === 'idle') return 0;
    const elapsedSec = durationMinutes * 60 - remainingSeconds;
    return Math.max(0, elapsedSec / 60);
  }, [timerState, durationMinutes, remainingSeconds]);

  const remainingMinutes = useMemo(() => {
    return Math.max(1, Math.ceil(remainingSeconds / 60));
  }, [remainingSeconds]);

  const value = useMemo(
    () => ({
      durationMinutes,
      remainingSeconds,
      timerState,
      selectedTaskId,
      selectedTaskTitle,
      activeSessionStartMinute,
      todayFocusSessions,
      recentSessions,
      elapsedMinutes,
      remainingMinutes,
      // Ambient sound
      activeSoundId,
      soundOptions,
      soundVolume,
      soundEnabled,
      isSoundPlaying,
      selectSound,
      clearSound,
      setSoundOption,
      setSoundVolume,
      toggleSoundPlay,
      // Timer actions
      setDurationMinutes,
      setRemainingSeconds,
      selectTask,
      startFocusTask,
      loadRecentSessions,
      handleStart,
      handlePauseResume,
      handleAddOneMinute,
      handleStopReset,
      loadTodayFocusSessions,
    }),
    [
      durationMinutes,
      remainingSeconds,
      timerState,
      selectedTaskId,
      selectedTaskTitle,
      activeSessionStartMinute,
      todayFocusSessions,
      recentSessions,
      elapsedMinutes,
      remainingMinutes,
      activeSoundId,
      soundOptions,
      soundVolume,
      soundEnabled,
      isSoundPlaying,
      selectSound,
      clearSound,
      setSoundOption,
      setSoundVolume,
      toggleSoundPlay,
      selectTask,
      startFocusTask,
      loadRecentSessions,
      handleStart,
      handlePauseResume,
      handleAddOneMinute,
      handleStopReset,
      loadTodayFocusSessions,
    ]
  );

  return <FocusTimerContext.Provider value={value}>{children}</FocusTimerContext.Provider>;
};

export function useFocusTimer() {
  const context = useContext(FocusTimerContext);
  if (!context) {
    throw new Error('useFocusTimer must be used within a FocusTimerProvider');
  }
  return context;
}
