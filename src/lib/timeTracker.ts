import { useEffect, useState } from 'react';
import { taskRepo } from '@/repositories';

export interface ActiveTimer {
  taskId: string;
  taskTitle: string;
  startedAt: number; // epoch ms
}

const TIMER_KEY = 'box:active_task_timer_v1';
const TIMER_EVENT = 'box:task-timer-change';

function emitTimer(next: ActiveTimer | null) {
  try {
    if (next) localStorage.setItem(TIMER_KEY, JSON.stringify(next));
    else localStorage.removeItem(TIMER_KEY);
    window.dispatchEvent(new CustomEvent(TIMER_EVENT, { detail: next }));
  } catch {}
}

export function getActiveTimer(): ActiveTimer | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(TIMER_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as ActiveTimer;
    if (!parsed?.taskId || !parsed?.startedAt) return null;
    return parsed;
  } catch {
    return null;
  }
}

export async function startTaskTimer(taskId: string, taskTitle: string): Promise<void> {
  const existing = getActiveTimer();
  if (existing && existing.taskId !== taskId) {
    await stopTaskTimer();
  }
  emitTimer({ taskId, taskTitle, startedAt: Date.now() });
}

export async function stopTaskTimer(): Promise<number> {
  const current = getActiveTimer();
  if (!current) return 0;
  emitTimer(null);
  const elapsedMin = Math.max(1, Math.round((Date.now() - current.startedAt) / 60000));
  try {
    const task = await taskRepo.getById(current.taskId);
    if (task) {
      const nextTracked = (task.tracked_minutes ?? 0) + elapsedMin;
      const history = [
        ...(task.history ?? []),
        {
          at: new Date().toISOString(),
          text: `ثبت ${elapsedMin} دقیقه زمان کار`,
        },
      ].slice(-30);
      await taskRepo.update(task.id, {
        tracked_minutes: nextTracked,
        history,
      });
      window.dispatchEvent(new Event('task-updated'));
      window.dispatchEvent(new Event('box:data-changed'));
    }
  } catch {}
  return elapsedMin;
}

export function formatElapsedSeconds(totalSec: number): string {
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  if (h > 0) {
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function useActiveTaskTimer() {
  const [timer, setTimer] = useState<ActiveTimer | null>(() => getActiveTimer());
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const onChange = (e: Event) => {
      const detail = (e as CustomEvent<ActiveTimer | null>).detail;
      setTimer(detail ?? getActiveTimer());
      setNow(Date.now());
    };
    window.addEventListener(TIMER_EVENT, onChange);
    return () => window.removeEventListener(TIMER_EVENT, onChange);
  }, []);

  useEffect(() => {
    if (!timer) return;
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [timer]);

  const elapsedSeconds = timer ? Math.max(0, Math.floor((now - timer.startedAt) / 1000)) : 0;

  return {
    timer,
    elapsedSeconds,
    elapsedLabel: formatElapsedSeconds(elapsedSeconds),
    start: startTaskTimer,
    stop: stopTaskTimer,
  };
}
