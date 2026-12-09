import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  RiArrowDownSLine,
  RiCheckLine,
  RiEqualizerLine,
  RiHeadphoneLine,
  RiPauseLine,
  RiPlayLine,
  RiRestartLine,
  RiSparklingFill,
  RiVolumeMuteLine,
  RiVolumeUpLine,
} from '@remixicon/react';
import { taskRepo } from '@/repositories';
import type { Task } from '@/types/models';
import { toPersianDigits } from '@/lib/jalali';
import { cn } from '@/lib/utils';
import { PageHeader } from '@/components/shared/PageHeader';
import { useFocusTimer } from './FocusTimerContext';
import { describeAmbientSelection } from './ambientSounds';
import { AmbientSoundPicker } from './AmbientSoundPicker';
import { Segmented } from '@/components/ui/segmented';
import { FocusHistory } from './FocusHistory';
import { formatCountdown, formatFocusDuration } from './format';

const PRESET_MINUTES = [15, 25, 45, 60];

const formatClock = (date: Date): string =>
  `${toPersianDigits(date.getHours())}:${toPersianDigits(String(date.getMinutes()).padStart(2, '0'))}`;

const SoundBars: React.FC<{ active?: boolean }> = ({ active = false }) => (
  <span className="flex h-4 items-end gap-0.5" aria-hidden>
    {[7, 13, 9, 15].map((height, index) => (
      <span
        key={index}
        className={cn(
          'w-0.5 rounded-full transition-colors',
          active ? 'animate-pulse bg-emerald-500' : 'bg-muted-foreground/30'
        )}
        style={{
          height,
          animationDelay: active ? `${index * 110}ms` : undefined,
        }}
      />
    ))}
  </span>
);

/**
 * Focus / time tracking.
 *
 * The timer is the session's control surface: choose a task, choose a
 * soundscape, start. Playback follows the timer exactly, so pausing focus
 * pauses the room and resuming brings it back.
 */
interface FocusViewProps {
  /** Incremented when the Windows taskbar asks for the sound picker. */
  soundPickerRequest?: number;
  onSoundPickerRequestHandled?: () => void;
}

export const FocusView: React.FC<FocusViewProps> = ({
  soundPickerRequest = 0,
  onSoundPickerRequestHandled,
}) => {
  const {
    durationMinutes,
    remainingSeconds,
    timerState,
    selectedTaskId,
    selectedTaskTitle,
    todayFocusSessions,
    recentSessions,
    elapsedMinutes,
    activeSoundId,
    soundOptions,
    soundEnabled,
    isSoundPlaying,
    toggleSoundPlay,
    setDurationMinutes,
    setRemainingSeconds,
    selectTask,
    handleStart,
    handlePauseResume,
    handleAddOneMinute,
    handleStopReset,
  } = useFocusTimer();

  const [isDragging, setIsDragging] = useState(false);
  const [soundPickerOpen, setSoundPickerOpen] = useState(false);
  const dialRef = useRef<SVGSVGElement | null>(null);

  const [tasks, setTasks] = useState<Task[]>([]);
  const [openMenu, setOpenMenu] = useState<'task' | null>(null);
  const menuRef = useRef<HTMLElement | null>(null);

  const isActive = timerState === 'running' || timerState === 'paused';
  const hasSound = activeSoundId !== null;

  useEffect(() => {
    if (!soundPickerRequest) return;
    setSoundPickerOpen(true);
    onSoundPickerRequestHandled?.();
  }, [soundPickerRequest, onSoundPickerRequestHandled]);

  useEffect(() => {
    taskRepo
      .list()
      .then((all) => setTasks(all.filter((task) => task.status === 'open')))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!openMenu) return;
    const onPointerDown = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) setOpenMenu(null);
    };
    document.addEventListener('mousedown', onPointerDown);
    return () => document.removeEventListener('mousedown', onPointerDown);
  }, [openMenu]);

  const selectedTask = useMemo(
    () => tasks.find((task) => task.id === selectedTaskId) || null,
    [tasks, selectedTaskId]
  );
  const taskLabel =
    selectedTask?.title ?? (selectedTaskId ? selectedTaskTitle || 'کار انتخاب‌شده' : 'تمرکز آزاد');

  const todayMinutes = useMemo(
    () => todayFocusSessions.reduce((sum, session) => sum + (session.duration_minutes || 0), 0),
    [todayFocusSessions]
  );

  const endLabel = useMemo(
    () => formatClock(new Date(Date.now() + remainingSeconds * 1000)),
    [remainingSeconds]
  );

  // Interactive dial drag (idle only): map the pointer angle to minutes.
  const updateMinutesFromPointer = (clientX: number, clientY: number) => {
    if (!dialRef.current) return;
    const rect = dialRef.current.getBoundingClientRect();
    const dx = clientX - (rect.left + rect.width / 2);
    const dy = clientY - (rect.top + rect.height / 2);

    let angleFromTop = Math.atan2(dy, dx) + Math.PI / 2;
    if (angleFromTop < 0) angleFromTop += 2 * Math.PI;

    let minutes = Math.round((angleFromTop / (2 * Math.PI)) * 60);
    if (minutes <= 0) minutes = angleFromTop > Math.PI ? 60 : 1;
    if (minutes > 60) minutes = 60;

    setDurationMinutes(minutes);
    setRemainingSeconds(minutes * 60);
  };

  const handlePointerDown = (event: React.PointerEvent<SVGSVGElement>) => {
    if (timerState !== 'idle') return;
    event.currentTarget.setPointerCapture(event.pointerId);
    setIsDragging(true);
    updateMinutesFromPointer(event.clientX, event.clientY);
  };

  const handlePointerMove = (event: React.PointerEvent<SVGSVGElement>) => {
    if (!isDragging || timerState !== 'idle') return;
    updateMinutesFromPointer(event.clientX, event.clientY);
  };

  const handlePointerUp = (event: React.PointerEvent<SVGSVGElement>) => {
    if (!isDragging) return;
    setIsDragging(false);
    try {
      event.currentTarget.releasePointerCapture(event.pointerId);
    } catch {
      /* pointer already released */
    }
  };

  // Dial geometry
  const dialRadius = 104;
  const strokeWidth = 14.5;
  const circumference = 2 * Math.PI * dialRadius;
  const fraction =
    timerState === 'idle'
      ? Math.min(1, Math.max(0, durationMinutes / 60))
      : Math.min(1, Math.max(0, remainingSeconds / 3600));
  const strokeDashoffset = circumference * (1 - fraction);

  const strokeTicks = useMemo(() => {
    const totalDegrees = fraction * 360;
    if (totalDegrees < 8) return [];

    const span = Math.min(100, Math.max(14, totalDegrees - 8));
    const endDeg = totalDegrees - 4.5;
    const startDeg = endDeg - span;
    const step = 2.4;
    const count = Math.floor((endDeg - startDeg) / step);

    const ticks: Array<{ x1: number; y1: number; x2: number; y2: number; opacity: number }> = [];
    for (let index = 0; index < count; index += 1) {
      const radians = ((startDeg + index * step - 90) * Math.PI) / 180;
      const progress = index / Math.max(1, count - 1);
      ticks.push({
        x1: 140 + (dialRadius - 4.6) * Math.cos(radians),
        y1: 140 + (dialRadius - 4.6) * Math.sin(radians),
        x2: 140 + (dialRadius + 4.6) * Math.cos(radians),
        y2: 140 + (dialRadius + 4.6) * Math.sin(radians),
        opacity: Math.pow(progress, 1.2) * 0.78,
      });
    }
    return ticks;
  }, [fraction]);

  const arrow = useMemo(() => {
    const totalDegrees = fraction * 360;
    if (totalDegrees < 6) return null;
    const degrees = totalDegrees - 3.4;
    const radians = ((degrees - 90) * Math.PI) / 180;
    return {
      x: 140 + dialRadius * Math.cos(radians),
      y: 140 + dialRadius * Math.sin(radians),
      rotation: degrees - 90 + (timerState === 'idle' ? 0 : 180),
    };
  }, [fraction, timerState]);

  const activeStroke =
    timerState === 'running'
      ? 'hsl(var(--primary))'
      : timerState === 'paused'
      ? '#f59e0b'
      : timerState === 'completed'
      ? '#10b981'
      : 'var(--focus-dark-theme, #474c5d)';

  const statusLabel =
    timerState === 'running'
      ? 'در حال تمرکز'
      : timerState === 'paused'
      ? 'متوقف شده'
      : timerState === 'completed'
      ? 'تمام شد'
      : 'آماده';

  const statusClasses =
    timerState === 'running'
      ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
      : timerState === 'paused'
      ? 'bg-amber-500/10 text-amber-700 dark:text-amber-300'
      : timerState === 'completed'
      ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
      : 'bg-foreground/[0.05] text-muted-foreground';

  const dotClasses =
    timerState === 'running'
      ? 'bg-emerald-500 animate-pulse'
      : timerState === 'paused'
      ? 'bg-amber-500'
      : timerState === 'completed'
      ? 'bg-emerald-500'
      : 'bg-foreground/25';

  return (
    <div dir="rtl" className="mx-auto w-full max-w-[1000px] px-4 pb-28 pt-3 font-sans sm:px-6">
      <PageHeader
        title="تمرکز"
        description="یک بازهٔ آرام برای کار عمیق"
        className="px-1 pt-5 sm:px-1 sm:pt-5"
        actions={
          <div className="text-left">
            <p className="text-[11px] leading-4 text-muted-foreground">امروز</p>
            <p className="mt-0.5 text-[13px] font-semibold tabular-nums text-foreground">
              {formatFocusDuration(todayMinutes)}
            </p>
          </div>
        }
      />

      <div className="mt-4 grid gap-4 px-1 xl:grid-cols-[minmax(0,420px)_minmax(0,1fr)] xl:items-start">
        {/* ── Timer ─────────────────────────────────────────────── */}
        <section
          ref={menuRef}
          className={cn(
            'relative overflow-hidden rounded-[26px] border bg-card p-4 shadow-[0_1px_2px_rgba(0,0,0,0.04)] transition-colors sm:p-5',
            timerState === 'running'
              ? 'border-emerald-500/20'
              : timerState === 'paused'
              ? 'border-amber-500/25'
              : 'border-border/70'
          )}
        >
          {timerState === 'running' && (
            <div className="pointer-events-none absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-emerald-500/[0.06] to-transparent" />
          )}

          <div className="relative flex items-center justify-between gap-2">
            <span
              className={cn(
                'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10.5px] font-medium',
                statusClasses
              )}
            >
              <span className={cn('size-1.5 rounded-full', dotClasses)} />
              {statusLabel}
            </span>
            <span className="text-[10.5px] tabular-nums text-muted-foreground">
              {isActive
                ? `پایان تا ${endLabel}`
                : timerState === 'completed'
                ? 'جلسه ثبت شد'
                : 'بدون شمارش'}
            </span>
          </div>

          {/* Task the session is tracked against */}
          <div className="relative mt-3">
            <button
              type="button"
              onClick={() => setOpenMenu(openMenu === 'task' ? null : 'task')}
              className="flex w-full items-center justify-between gap-2 rounded-xl bg-foreground/[0.04] px-3 py-2 text-right transition-colors hover:bg-foreground/[0.06]"
            >
              <span className="flex min-w-0 items-center gap-1.5 text-[12px] font-medium text-foreground">
                {selectedTaskId ? (
                  <RiCheckLine className="size-3.5 shrink-0 text-primary" />
                ) : (
                  <RiSparklingFill className="size-3.5 shrink-0 text-muted-foreground" />
                )}
                <span className="truncate">{taskLabel}</span>
              </span>
              <RiArrowDownSLine className="size-4 shrink-0 text-muted-foreground" />
            </button>

            {openMenu === 'task' && (
              <div className="absolute inset-x-0 top-full z-[126] mt-1 max-h-64 overflow-y-auto rounded-2xl border border-border/70 bg-popover/95 p-1.5 shadow-xl backdrop-blur-xl">
                <button
                  type="button"
                  onClick={() => {
                    selectTask(null);
                    setOpenMenu(null);
                  }}
                  className={cn(
                    'flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-right text-[12px] transition-colors',
                    !selectedTaskId
                      ? 'bg-foreground/[0.06] font-medium text-foreground'
                      : 'text-muted-foreground hover:bg-foreground/[0.04] hover:text-foreground'
                  )}
                >
                  <span className="flex items-center gap-2">
                    <RiSparklingFill className="size-3.5" />
                    تمرکز آزاد
                  </span>
                  {!selectedTaskId && <RiCheckLine className="size-3.5" />}
                </button>

                <div className="my-1 h-px bg-border/60" />

                {tasks.length === 0 ? (
                  <p className="px-2 py-3 text-center text-[11.5px] text-muted-foreground">
                    کار بازی وجود ندارد
                  </p>
                ) : (
                  tasks.map((task) => {
                    const isSelected = task.id === selectedTaskId;
                    return (
                      <button
                        key={task.id}
                        type="button"
                        onClick={() => {
                          selectTask({ id: task.id, title: task.title });
                          setOpenMenu(null);
                        }}
                        className={cn(
                          'flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-right text-[12px] transition-colors',
                          isSelected
                            ? 'bg-foreground/[0.06] font-medium text-foreground'
                            : 'text-foreground/85 hover:bg-foreground/[0.04]'
                        )}
                      >
                        <span className="truncate">{task.title}</span>
                        {isSelected && <RiCheckLine className="size-3.5 shrink-0" />}
                      </button>
                    );
                  })
                )}
              </div>
            )}
          </div>

          {/* Soundscape */}
          <div className="mt-2 flex items-stretch gap-2">
            <button
              type="button"
              onClick={() => setSoundPickerOpen(true)}
              className="group flex min-w-0 flex-1 items-center gap-2.5 rounded-xl bg-foreground/[0.035] px-3 py-2 text-right transition-colors hover:bg-foreground/[0.06]"
            >
              <span
                className={cn(
                  'flex size-7 shrink-0 items-center justify-center rounded-lg transition-colors',
                  hasSound && isSoundPlaying
                    ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                    : 'bg-foreground/[0.05] text-muted-foreground group-hover:text-foreground'
                )}
              >
                <RiHeadphoneLine className="size-4" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[10px] text-muted-foreground">صدای محیطی</span>
                <span className="block truncate text-[12px] font-medium text-foreground">
                  {hasSound
                    ? describeAmbientSelection(activeSoundId, soundOptions)
                    : 'یک صدا انتخاب کن'}
                </span>
              </span>
              {isSoundPlaying ? (
                <SoundBars active />
              ) : (
                <RiArrowDownSLine className="size-4 shrink-0 text-muted-foreground" />
              )}
            </button>
            <button
              type="button"
              onClick={toggleSoundPlay}
              disabled={!hasSound}
              title={
                !hasSound
                  ? 'اول یک صدا انتخاب کن'
                  : isSoundPlaying
                  ? 'قطع صدای تمرکز'
                  : 'پخش صدای تمرکز'
              }
              aria-label={isSoundPlaying ? 'قطع صدای تمرکز' : 'پخش صدای تمرکز'}
              className={cn(
                'flex w-10 shrink-0 items-center justify-center rounded-xl transition-colors',
                hasSound
                  ? isSoundPlaying
                    ? 'bg-emerald-500/10 text-emerald-600 hover:bg-emerald-500/15 dark:text-emerald-400'
                    : 'bg-foreground/[0.04] text-muted-foreground hover:bg-foreground/[0.07] hover:text-foreground'
                  : 'cursor-not-allowed bg-foreground/[0.025] text-muted-foreground/35'
              )}
            >
              {isSoundPlaying ? (
                <RiVolumeUpLine className="size-4" />
              ) : (
                <RiVolumeMuteLine className="size-4" />
              )}
            </button>
          </div>

          {/* Dial */}
          <div className="relative mt-2 flex items-center justify-center">
            <div
              className={cn(
                'pointer-events-none absolute size-[218px] rounded-full transition-colors duration-500',
                timerState === 'running'
                  ? 'bg-emerald-500/[0.035]'
                  : timerState === 'paused'
                  ? 'bg-amber-500/[0.04]'
                  : 'bg-transparent'
              )}
            />
            <svg
              ref={dialRef}
              viewBox="0 0 280 280"
              className={cn(
                'size-[248px] touch-none',
                timerState === 'idle' ? 'cursor-grab active:cursor-grabbing' : 'cursor-default'
              )}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
            >
              <circle
                cx="140"
                cy="140"
                r={dialRadius}
                fill="none"
                stroke="var(--focus-track-neutral, rgba(140, 145, 160, 0.18))"
                strokeWidth={strokeWidth}
              />
              <circle
                cx="140"
                cy="140"
                r={dialRadius}
                fill="none"
                stroke={activeStroke}
                strokeWidth={strokeWidth}
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={strokeDashoffset}
                className="origin-center -rotate-90 transition-[stroke-dashoffset,stroke] duration-200 ease-out"
              />

              {strokeTicks.map((tick, index) => (
                <line
                  key={index}
                  x1={tick.x1}
                  y1={tick.y1}
                  x2={tick.x2}
                  y2={tick.y2}
                  stroke="white"
                  strokeWidth="1.3"
                  strokeLinecap="round"
                  style={{ opacity: tick.opacity }}
                />
              ))}

              {arrow && (
                <g
                  transform={`translate(${arrow.x}, ${arrow.y}) rotate(${arrow.rotation})`}
                  className="text-white"
                >
                  <line
                    x1="0"
                    y1="-3.5"
                    x2="0"
                    y2="2.5"
                    stroke="currentColor"
                    strokeWidth="1.6"
                    strokeLinecap="round"
                  />
                  <path
                    d="M -2.8 0 L 0 2.8 L 2.8 0"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.6"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </g>
              )}

              {timerState === 'idle' && (
                <g className="pointer-events-none select-none fill-muted-foreground/60 font-sans text-[11px] font-medium">
                  <text x="140" y="22" textAnchor="middle" dominantBaseline="central">
                    {toPersianDigits(60)}
                  </text>
                  <text x="258" y="140" textAnchor="middle" dominantBaseline="central">
                    {toPersianDigits(15)}
                  </text>
                  <text x="140" y="258" textAnchor="middle" dominantBaseline="central">
                    {toPersianDigits(30)}
                  </text>
                  <text x="22" y="140" textAnchor="middle" dominantBaseline="central">
                    {toPersianDigits(45)}
                  </text>
                </g>
              )}
            </svg>

            <div className="pointer-events-none absolute inset-0 flex select-none flex-col items-center justify-center">
              {timerState === 'completed' ? (
                <>
                  <span className="flex size-14 items-center justify-center rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                    <RiCheckLine className="size-8" />
                  </span>
                  <span className="mt-2 text-[13px] font-semibold text-foreground">
                    جلسه کامل شد
                  </span>
                  <span className="mt-1 text-[10.5px] text-muted-foreground">
                    {formatFocusDuration(durationMinutes)} تمرکز
                  </span>
                </>
              ) : timerState === 'idle' ? (
                <>
                  <span className="text-[52px] font-semibold leading-none tracking-tight text-foreground">
                    {toPersianDigits(durationMinutes)}
                  </span>
                  <span className="mt-1.5 text-[11px] text-muted-foreground">دقیقه</span>
                  <span className="mt-1 text-[10.5px] tabular-nums text-muted-foreground/70">
                    تا {endLabel}
                  </span>
                </>
              ) : (
                <>
                  <span className="text-[42px] font-semibold leading-none tracking-tight text-foreground tabular-nums">
                    {formatCountdown(remainingSeconds)}
                  </span>
                  <span
                    className={cn(
                      'mt-1.5 text-[11px] font-medium',
                      timerState === 'running'
                        ? 'text-rose-500 dark:text-rose-400'
                        : 'text-amber-500'
                    )}
                  >
                    {statusLabel}
                  </span>
                  <span className="mt-1 text-[10.5px] tabular-nums text-muted-foreground/70">
                    تا {endLabel}
                  </span>
                </>
              )}
            </div>
          </div>

          {/* Duration presets (idle) */}
          {timerState === 'idle' && (
            <Segmented
              ariaLabel="مدت تمرکز"
              value={String(durationMinutes)}
              onChange={(next) => {
                const minutes = Number(next);
                setDurationMinutes(minutes);
                setRemainingSeconds(minutes * 60);
              }}
              className="mt-1 w-full [&>button]:flex-1"
              items={PRESET_MINUTES.map((minutes) => ({
                value: String(minutes),
                label: toPersianDigits(minutes),
              }))}
            />
          )}

          {/* Controls */}
          <div className="mt-3">
            {isActive ? (
              <>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={handleAddOneMinute}
                    className="flex h-11 items-center justify-center gap-1 rounded-full bg-foreground/[0.06] text-[12.5px] font-medium text-foreground transition-colors hover:bg-foreground/[0.1]"
                  >
                    +۱ دقیقه
                  </button>
                  <button
                    type="button"
                    onClick={handlePauseResume}
                    className={cn(
                      'flex h-11 items-center justify-center gap-1.5 rounded-full text-[12.5px] font-semibold transition-opacity hover:opacity-90',
                      timerState === 'running'
                        ? 'bg-foreground text-background'
                        : 'bg-emerald-600 text-white'
                    )}
                  >
                    {timerState === 'running' ? (
                      <>
                        <RiPauseLine className="size-4" />
                        مکث
                      </>
                    ) : (
                      <>
                        <RiPlayLine className="size-4" />
                        ادامه
                      </>
                    )}
                  </button>
                </div>
                <button
                  type="button"
                  onClick={handleStopReset}
                  className="mt-2 flex w-full items-center justify-center gap-1.5 py-1 text-[11px] text-muted-foreground transition-colors hover:text-foreground"
                >
                  <RiRestartLine className="size-3.5" />
                  پایان جلسه
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={handleStart}
                className="flex h-11 w-full items-center justify-center gap-1.5 rounded-full bg-foreground text-[12.5px] font-semibold text-background transition-opacity hover:opacity-90"
              >
                <RiPlayLine className="size-4" />
                {timerState === 'completed'
                  ? 'یک جلسهٔ دیگر'
                  : `شروع ${toPersianDigits(durationMinutes)} دقیقه‌ای`}
              </button>
            )}
          </div>

          {timerState === 'paused' && (
            <div className="mt-3 flex items-start gap-2 rounded-xl bg-amber-500/[0.08] px-3 py-2 text-[10.5px] leading-5 text-amber-700 dark:text-amber-300">
              <RiPauseLine className="mt-0.5 size-3.5 shrink-0" />
              <span>تمرکز و صدا متوقف شده‌اند. با «ادامه»، هر دو دوباره شروع می‌شوند.</span>
            </div>
          )}

          {isActive && (
            <div className="mt-2 flex items-center justify-between gap-2 text-[10.5px] text-muted-foreground/80">
              <span>{formatFocusDuration(elapsedMinutes)} از این جلسه گذشته است</span>
              {hasSound && (
                <span className="flex items-center gap-1.5">
                  {isSoundPlaying ? (
                    <>
                      <RiEqualizerLine className="size-3.5 text-emerald-500" />
                      صدا روشن
                    </>
                  ) : soundEnabled ? (
                    'صدا آماده'
                  ) : (
                    'صدا خاموش'
                  )}
                </span>
              )}
            </div>
          )}
        </section>

        {/* ── History / time tracker ───────────────────────────── */}
        <FocusHistory sessions={recentSessions} />
      </div>

      <AmbientSoundPicker open={soundPickerOpen} onOpenChange={setSoundPickerOpen} />
    </div>
  );
};
