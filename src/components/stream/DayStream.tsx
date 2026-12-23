import React, { useState, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import type { Task, EventItem, Note, Tag, TimeOfDay } from '@/types/models';
import { TaskItemRow } from './TaskItemRow';
import { NoteItemRow } from './NoteItemRow';
import { EventItemRow } from './EventItemRow';
import { setupDragCardGhost } from '@/lib/drag';
import { getTaskDragId } from '@/lib/taskDrag';
import { CardDropPreview } from './CardDropPreview';
import { toPersianDigits, getTodayJalaliKey } from '@/lib/jalali';
import { cn } from '@/lib/utils';
import { triggerHaptic } from '@/lib/capacitor';
import { HugeiconsIcon } from '@hugeicons/react';
import { ChevronDown } from 'lucide-react';
import { RiAddLine } from '@remixicon/react';
import { taskRepo } from '@/repositories';
import { QuickCaptureInput } from '@/components/capture/QuickCaptureInput';
import { BulkTaskActionBar } from '@/components/tasks/BulkTaskActionBar';
import { useNotebook } from '@/components/notebook/NotebookContext';

export type UnifiedStreamItem =
  | { id: string; type: 'task'; data: Task }
  | { id: string; type: 'note'; data: Note }
  | { id: string; type: 'event'; data: EventItem };

interface DayStreamProps {
  selectedDateKey: string;
  tasks: Task[];
  notes: Note[];
  events: EventItem[];
  tagsMap: Record<string, Tag>;
  onStatusChanged: () => void;
  onMigrateTask: (taskId: string, targetDate?: string) => void;
  onGoToToday?: () => void;
  onOpenAdd?: (initialTimeOfDay?: TimeOfDay) => void;
  /** Which section has the inline composer open, if any. */
  inlineAddSection?: TimeOfDay | null;
  onOpenInlineAdd?: (timeOfDay: TimeOfDay) => void;
  onCloseInlineAdd?: () => void;
  newlyAddedTaskId?: string | null;
  isLoading?: boolean;
  todayDoneCount?: number;
  dailyTaskGoal?: number;
  enableDaySections?: boolean;
  goalPillRef?: React.Ref<HTMLElement>;
}

function getPriorityScore(item: UnifiedStreamItem): number {
  if (item.type === 'task') {
    return item.data.priority || 0;
  }
  return 0;
}

function isItemPinned(item: UnifiedStreamItem): boolean {
  if (item.type === 'task') return !!item.data.pinned;
  if (item.type === 'note') return !!item.data.pinned;
  return false;
}

function isItemDone(item: UnifiedStreamItem): boolean {
  if (item.type === 'task') return item.data.status === 'done';
  return false;
}

function getItemCreationTime(item: UnifiedStreamItem): number {
  if (item.data.created_at) {
    const t = new Date(item.data.created_at).getTime();
    if (!isNaN(t)) return t;
  }
  return 0;
}

function getItemTitle(item: UnifiedStreamItem): string {
  if (item.type === 'task') return item.data.title || '';
  if (item.type === 'note') return item.data.title || item.data.body || '';
  if (item.type === 'event') return item.data.title || '';
  return '';
}

function sortStreamItems(
  items: UnifiedStreamItem[],
  sortBy: 'priority' | 'created' | 'alpha'
): UnifiedStreamItem[] {
  return [...items].sort((a, b) => {
    // 1. Pinned items always on top
    const aPinned = isItemPinned(a);
    const bPinned = isItemPinned(b);
    if (aPinned && !bPinned) return -1;
    if (!aPinned && bPinned) return 1;

    // 2. Completed items always at the bottom
    const aDone = isItemDone(a);
    const bDone = isItemDone(b);
    if (!aDone && bDone) return -1;
    if (aDone && !bDone) return 1;

    // 2.5 Manual order, once the user reordered the day (persisted on tasks).
    if (
      a.type === 'task' &&
      b.type === 'task' &&
      a.data.order !== undefined &&
      b.data.order !== undefined &&
      a.data.order !== b.data.order
    ) {
      return a.data.order - b.data.order;
    }

    // 3. Sort strategy
    if (sortBy === 'priority') {
      const aPrio = getPriorityScore(a);
      const bPrio = getPriorityScore(b);
      if (aPrio !== bPrio) {
        return bPrio - aPrio; // Higher priority first (3 > 2 > 1 > 0)
      }
      // If priorities are equal, sort chronologically
      const aTime = getItemCreationTime(a);
      const bTime = getItemCreationTime(b);
      return aTime - bTime;
    }

    if (sortBy === 'alpha') {
      return getItemTitle(a).localeCompare(getItemTitle(b));
    }

    // sortBy === 'created'
    const aTime = getItemCreationTime(a);
    const bTime = getItemCreationTime(b);
    return aTime - bTime;
  });
}

export function getItemTimeOfDay(item: UnifiedStreamItem): TimeOfDay {
  if (item.type === 'task') {
    if (item.data.time_of_day) {
      return item.data.time_of_day;
    }
    if (item.data.due_time) {
      const timeMatch = item.data.due_time.match(/(\d{1,2}):(\d{2})/);
      if (timeMatch) {
        const h = parseInt(timeMatch[1], 10);
        if (h >= 5 && h < 12) return 'morning';
        if (h >= 12 && h < 17) return 'day';
        if (h >= 17 && h < 24) return 'evening';
      }
    }
    return 'anytime';
  }
  if (item.type === 'event' && item.data.start_at) {
    const timeMatch = item.data.start_at.match(/(\d{1,2}):(\d{2})/);
    if (timeMatch) {
      const h = parseInt(timeMatch[1], 10);
      if (h >= 5 && h < 12) return 'morning';
      if (h >= 12 && h < 17) return 'day';
      if (h >= 17 && h < 24) return 'evening';
    }
  }
  return 'anytime';
}

import { TIME_OF_DAY_SECTIONS } from './timeOfDayConfig';
import type { TimeOfDaySectionConfig } from './timeOfDayConfig';
export type { TimeOfDaySectionConfig };
export { TIME_OF_DAY_SECTIONS };

export const DayStream: React.FC<DayStreamProps> = React.memo(({
  selectedDateKey,
  tasks,
  notes,
  events,
  tagsMap,
  onStatusChanged,
  onMigrateTask,
  onOpenAdd,
  inlineAddSection = null,
  onOpenInlineAdd,
  onCloseInlineAdd,
  newlyAddedTaskId,
  isLoading,
  todayDoneCount: _todayDoneCount = 0,
  dailyTaskGoal: _dailyTaskGoal = 5,
  enableDaySections = false,
  goalPillRef: _goalPillRef,
}) => {
  const [filterType] = useState<'all' | 'task' | 'note' | 'event'>('all');
  const [sortBy] = useState<'priority' | 'created' | 'alpha'>('priority');
  const [isDragOverEmpty, setIsDragOverEmpty] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const dragEnterCountRef = useRef(0);
  const { boxes } = useNotebook();

  const toggleSelectTask = (taskId: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(taskId)) next.delete(taskId);
      else next.add(taskId);
      return next;
    });
  };
  const clearSelection = () => setSelectedIds(new Set());
  const selectionMode = selectedIds.size > 0;
  const selectedTasks = useMemo(
    () => tasks.filter((t) => selectedIds.has(t.id)),
    [tasks, selectedIds]
  );
  const allTags = useMemo(() => Object.values(tagsMap || {}), [tagsMap]);

  useEffect(() => {
    if (selectedIds.size === 0) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelectedIds(new Set());
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedIds.size]);

  const todayKey = getTodayJalaliKey();
  const isToday = selectedDateKey === todayKey;

  // Unified items list
  const rawItems: UnifiedStreamItem[] = useMemo(() => {
    const list: UnifiedStreamItem[] = [];
    if (filterType === 'all' || filterType === 'task') {
      tasks.forEach((t) => {
        if (!t.pinned) list.push({ id: `task-${t.id}`, type: 'task', data: t });
      });
    }
    if (filterType === 'all' || filterType === 'note') {
      notes.forEach((n) => {
        if (!n.pinned) list.push({ id: `note-${n.id}`, type: 'note', data: n });
      });
    }
    if (filterType === 'all' || filterType === 'event') {
      events.forEach((e) => list.push({ id: `event-${e.id}`, type: 'event', data: e }));
    }
    return list;
  }, [tasks, notes, events, filterType]);

  // Sorted items
  const [streamItems, setStreamItems] = useState<UnifiedStreamItem[]>(() =>
    sortStreamItems(rawItems, sortBy)
  );

  const hasAnyItems = streamItems.length > 0;

  useEffect(() => {
    setStreamItems(sortStreamItems(rawItems, sortBy));
  }, [rawItems, sortBy]);

  // Time of Day sections state (open/close). Only explicit user choices are stored;
  // otherwise a section is open exactly when it has something in it.
  const [sectionOverrides, setSectionOverrides] = useState<Partial<Record<TimeOfDay, boolean>>>(() => {
    try {
      const saved = localStorage.getItem('second_brain_time_of_day_sections_v2');
      if (saved) {
        return JSON.parse(saved);
      }
    } catch {}
    return {};
  });

  const setSectionOpen = (key: TimeOfDay, open: boolean) => {
    setSectionOverrides((prev) => {
      const next = { ...prev, [key]: open };
      try {
        localStorage.setItem('second_brain_time_of_day_sections_v2', JSON.stringify(next));
      } catch {}
      return next;
    });
  };

  const [dragOverSection, setDragOverSection] = useState<TimeOfDay | null>(null);

  const handleSectionDragOver = (e: React.DragEvent, sectionKey: TimeOfDay) => {
    e.preventDefault();
    e.stopPropagation();
    e.dataTransfer.dropEffect = 'move';
    if (dragOverSection !== sectionKey) {
      setDragOverSection(sectionKey);
      // Reveal a collapsed section the moment a card hovers it, so it becomes a real target.
      const isOpen =
        sectionOverrides[sectionKey] ?? itemsBySection[sectionKey].length > 0;
      if (!isOpen) setSectionOpen(sectionKey, true);
    }
  };

  const handleSectionDragLeave = (e: React.DragEvent, sectionKey: TimeOfDay) => {
    if (e.currentTarget.contains(e.relatedTarget as Node)) return;
    if (dragOverSection === sectionKey) {
      setDragOverSection(null);
    }
  };

  const handleDropOnSection = async (e: React.DragEvent, sectionKey: TimeOfDay) => {
    e.preventDefault();
    e.stopPropagation();
    setDragOverSection(null);

    const textData = e.dataTransfer.getData('text/plain');
    const isMigrate = textData && textData.startsWith('migrate:');
    const migrateTaskId = isMigrate ? textData.replace('migrate:', '') : null;

    if (migrateTaskId) {
      await taskRepo.migrate(migrateTaskId, selectedDateKey);
      await taskRepo.update(migrateTaskId, { time_of_day: sectionKey });
      onStatusChanged();
      triggerHaptic('heavy');
      handleDragEnd();
      return;
    }

    const xTaskId = getTaskDragId(e);
    const dragIdx = draggedIndex;
    let targetTaskId: string | null = null;
    if (dragIdx !== null && streamItems[dragIdx]?.type === 'task') {
      targetTaskId = (streamItems[dragIdx].data as Task).id;
    } else if (xTaskId) {
      targetTaskId = xTaskId;
    }

    if (targetTaskId) {
      if (dragIdx === null) await taskRepo.migrate(targetTaskId, selectedDateKey);
      await taskRepo.update(targetTaskId, { time_of_day: sectionKey });
      onStatusChanged();
      triggerHaptic('medium');
    }
    handleDragEnd();
  };

  const itemsBySection = useMemo(() => {
    const map: Record<TimeOfDay, UnifiedStreamItem[]> = {
      anytime: [],
      morning: [],
      day: [],
      evening: [],
    };
    streamItems.forEach((item) => {
      const tod = getItemTimeOfDay(item);
      map[tod].push(item);
    });
    return map;
  }, [streamItems]);

  // Drag and Drop state
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);
  const [dropSlotIndex, setDropSlotIndex] = useState<number | null>(null);

  // Mobile Touch Drag and Drop state (with hold delay & card elevation)
  const [touchDragIndex, setTouchDragIndex] = useState<number | null>(null);
  const [touchDeltaY, setTouchDeltaY] = useState<number>(0);
  const touchHoldTimerRef = useRef<number | null>(null);
  const touchStartPosRef = useRef<{ x: number; y: number; index: number } | null>(null);
  const isTouchDraggingRef = useRef<boolean>(false);
  const targetSlotRef = useRef<number | null>(null);
  const justFinishedTouchDragRef = useRef<boolean>(false);

  const streamContainerRef = useRef<HTMLDivElement | null>(null);

  // FLIP layout animation refs for smooth, interrupt-safe reordering
  const itemElementsRef = useRef<Map<string, HTMLDivElement>>(new Map());
  const prevPositionsRef = useRef<Map<string, number>>(new Map());
  const prevDoneRef = useRef<Map<string, boolean>>(new Map());
  const activeAnimationsRef = useRef<Animation[]>([]);

  useLayoutEffect(() => {
    // Cancel any in-flight animations before measuring so rapid updates never snap
    activeAnimationsRef.current.forEach((anim) => anim.cancel());
    activeAnimationsRef.current = [];

    // Skip FLIP during HTML5 or touch drag-and-drop to avoid conflicts
    if (draggedIndex !== null || touchDragIndex !== null) return;

    const container = streamContainerRef.current;
    const containerTop = container ? container.getBoundingClientRect().top : 0;
    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const prevPositions = prevPositionsRef.current;
    const prevDone = prevDoneRef.current;
    const currentPositions = new Map<string, number>();
    const currentDone = new Map<string, boolean>();

    const itemDoneById = new Map<string, boolean>();
    streamItems.forEach((item) => {
      itemDoneById.set(item.id, isItemDone(item));
    });

    // 1. Measure positions relative to streamContainer (immune to scroll offset)
    itemElementsRef.current.forEach((el, id) => {
      if (!el) return;
      currentPositions.set(id, el.getBoundingClientRect().top - containerTop);
      currentDone.set(id, itemDoneById.get(id) ?? false);
    });

    if (!reducedMotion) {
      const nextAnimations: Animation[] = [];

      currentPositions.forEach((newTop, id) => {
        const el = itemElementsRef.current.get(id);
        if (!el) return;

        const prevTop = prevPositions.get(id);
        const wasDone = prevDone.get(id);
        const nowDone = currentDone.get(id) ?? false;

        // If a task just flipped done <-> open, let it settle quietly in its new spot
        // instead of flying across the whole list on top of other cards.
        if (wasDone !== undefined && wasDone !== nowDone) {
          const anim = el.animate(
            [
              { opacity: 0.2, transform: 'scale(0.985)' },
              { opacity: 1, transform: 'scale(1)' },
            ],
            { duration: 220, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' }
          );
          nextAnimations.push(anim);
          return;
        }

        if (prevTop !== undefined) {
          const deltaY = prevTop - newTop;
          if (Math.abs(deltaY) > 1 && Math.abs(deltaY) < 420) {
            const anim = el.animate(
              [
                { transform: `translate3d(0, ${deltaY}px, 0)` },
                { transform: 'translate3d(0, 0, 0)' },
              ],
              { duration: 240, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' }
            );
            nextAnimations.push(anim);
          }
        }
      });

      activeAnimationsRef.current = nextAnimations;
    }

    prevPositionsRef.current = currentPositions;
    prevDoneRef.current = currentDone;

    return () => {
      activeAnimationsRef.current.forEach((anim) => anim.cancel());
      activeAnimationsRef.current = [];
    };
  }, [streamItems, draggedIndex, touchDragIndex]);

  // Clean reorder helper
  const reorderItems = (fromIdx: number, toSlot: number) => {
    let targetIndex = toSlot;
    if (fromIdx < targetIndex) {
      targetIndex = targetIndex - 1;
    }

    if (fromIdx !== targetIndex && targetIndex >= 0 && targetIndex < streamItems.length) {
      const updated = [...streamItems];
      const [movedItem] = updated.splice(fromIdx, 1);
      updated.splice(targetIndex, 0, movedItem);
      setStreamItems(updated);
      // Persist the new order so a refresh does not reset it.
      const taskIds = updated
        .filter((entry): entry is { id: string; type: 'task'; data: Task } => entry.type === 'task')
        .map((entry) => entry.data.id);
      void taskRepo.reorder(taskIds);
    }
  };

  // Mobile Touch Drag handlers (300ms hold delay + elevated card lift)
  const handleTouchStart = (e: React.TouchEvent, index: number) => {
    if (e.touches.length > 1) return;

    // Do not initiate drag if user tapped an interactive button or control
    const target = e.target as HTMLElement | null;
    if (target && target.closest('button, input, textarea, a, [role="button"], .no-drag')) {
      return;
    }

    const touch = e.touches[0];
    touchStartPosRef.current = { x: touch.clientX, y: touch.clientY, index };

    if (touchHoldTimerRef.current) {
      window.clearTimeout(touchHoldTimerRef.current);
    }

    // 300ms hold delay: user holds firmly before drag begins ("یک کوچولو بیشتر باید نگه داره")
    touchHoldTimerRef.current = window.setTimeout(() => {
      isTouchDraggingRef.current = true;
      setTouchDragIndex(index);
      setTouchDeltaY(0);
      setDropSlotIndex(index);
      targetSlotRef.current = index;

      triggerHaptic('medium');
      if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
        try {
          navigator.vibrate(35);
        } catch {}
      }

      const onWindowTouchMove = (we: TouchEvent) => {
        if (!isTouchDraggingRef.current) return;
        if (we.cancelable) {
          we.preventDefault(); // Stop mobile browser scrolling while dragging
        }
        const t = we.touches[0];
        if (!t || !touchStartPosRef.current) return;

        const dy = t.clientY - touchStartPosRef.current.y;
        setTouchDeltaY(dy);

        // Auto-scroll when dragging near viewport edges
        const touchY = t.clientY;
        const edgeThreshold = 65;
        if (touchY < edgeThreshold) {
          window.scrollBy({ top: -7, behavior: 'auto' });
        } else if (window.innerHeight - touchY < edgeThreshold) {
          window.scrollBy({ top: 7, behavior: 'auto' });
        }

        // Determine target drop slot
        let newSlot = streamItems.length;
        for (let i = 0; i < streamItems.length; i++) {
          const it = streamItems[i];
          const el = itemElementsRef.current.get(it.id);
          if (el) {
            const rect = el.getBoundingClientRect();
            const midY = rect.top + rect.height / 2;
            if (touchY < midY) {
              newSlot = i;
              break;
            }
          }
        }

        if (newSlot !== targetSlotRef.current) {
          targetSlotRef.current = newSlot;
          setDropSlotIndex(newSlot);
        }
      };

      const onWindowTouchEnd = () => {
        window.removeEventListener('touchmove', onWindowTouchMove);
        window.removeEventListener('touchend', onWindowTouchEnd);
        window.removeEventListener('touchcancel', onWindowTouchEnd);

        if (isTouchDraggingRef.current) {
          justFinishedTouchDragRef.current = true;
          setTimeout(() => {
            justFinishedTouchDragRef.current = false;
          }, 350);

          const fromIdx = touchStartPosRef.current?.index ?? null;
          const toSlot = targetSlotRef.current;

          if (fromIdx !== null && toSlot !== null) {
            if (enableDaySections) {
              const sourceItem = streamItems[fromIdx];
              const targetItem = streamItems[Math.min(toSlot, streamItems.length - 1)];
              if (sourceItem && sourceItem.type === 'task' && targetItem) {
                const targetTod = getItemTimeOfDay(targetItem);
                if (sourceItem.data.time_of_day !== targetTod) {
                  taskRepo.update(sourceItem.data.id, { time_of_day: targetTod }).then(() => {
                    onStatusChanged();
                  });
                }
              }
            }
            reorderItems(fromIdx, toSlot);
          }
        }

        isTouchDraggingRef.current = false;
        setTouchDragIndex(null);
        setTouchDeltaY(0);
        setDropSlotIndex(null);
        setDragOverSection(null);
        targetSlotRef.current = null;
        touchStartPosRef.current = null;
      };

      window.addEventListener('touchmove', onWindowTouchMove, { passive: false });
      window.addEventListener('touchend', onWindowTouchEnd, { once: true });
      window.addEventListener('touchcancel', onWindowTouchEnd, { once: true });
    }, 300);
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    // If user moved > 8px before hold delay fired, cancel drag timer so natural scroll occurs
    if (touchHoldTimerRef.current && !isTouchDraggingRef.current) {
      const start = touchStartPosRef.current;
      if (start) {
        const touch = e.touches[0];
        const dist = Math.hypot(touch.clientX - start.x, touch.clientY - start.y);
        if (dist > 8) {
          window.clearTimeout(touchHoldTimerRef.current);
          touchHoldTimerRef.current = null;
        }
      }
    }
  };

  const handleTouchEnd = () => {
    if (touchHoldTimerRef.current && !isTouchDraggingRef.current) {
      window.clearTimeout(touchHoldTimerRef.current);
      touchHoldTimerRef.current = null;
      touchStartPosRef.current = null;
    }
  };

  const handleDragStart = (e: React.DragEvent<any>, index: number) => {
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', String(index));
    const item = streamItems[index];
    if (item && item.type === 'task') {
      e.dataTransfer.setData('application/x-task-id', item.data.id);
      try {
        e.dataTransfer.setData(
          'application/json',
          JSON.stringify({
            type: 'task',
            taskId: item.data.id,
            title: item.data.title,
            durationMinutes: item.data.duration_minutes || 60,
          })
        );
      } catch {}
    }
    setupDragCardGhost(e);
    setDraggedIndex(index);
  };

  const handleItemDragOver = (e: React.DragEvent, index: number) => {
    e.preventDefault();
    e.stopPropagation();
    e.dataTransfer.dropEffect = 'move';

    const rect = e.currentTarget.getBoundingClientRect();
    const isLowerHalf = e.clientY - rect.top > rect.height / 2;
    const targetSlot = isLowerHalf ? index + 1 : index;

    if (dropSlotIndex !== targetSlot) {
      setDropSlotIndex(targetSlot);
    }
  };

  const handleDragEnd = () => {
    setDraggedIndex(null);
    setDropSlotIndex(null);
    setDragOverSection(null);
    setIsDragOverEmpty(false);
    dragEnterCountRef.current = 0;
  };

  useEffect(() => {
    const handleGlobalDragEnd = () => {
      dragEnterCountRef.current = 0;
      setIsDragOverEmpty(false);
      setDraggedIndex(null);
      setDropSlotIndex(null);
      setDragOverSection(null);
    };
    window.addEventListener('dragend', handleGlobalDragEnd);
    return () => window.removeEventListener('dragend', handleGlobalDragEnd);
  }, []);

  const handleDropAtSlot = async (
    e: React.DragEvent,
    slot: number,
    targetSection?: TimeOfDay
  ) => {
    e.preventDefault();
    e.stopPropagation();
    setDragOverSection(null);

    // انتقال تسک از بخش روزهای قبل یا بعد به این روز
    const textData = e.dataTransfer.getData('text/plain');
    const isMigrate = textData && textData.startsWith('migrate:');
    const migrateTaskId = isMigrate ? textData.replace('migrate:', '') : null;

    if (migrateTaskId) {
      await taskRepo.migrate(migrateTaskId, selectedDateKey);
      if (targetSection) {
        await taskRepo.update(migrateTaskId, { time_of_day: targetSection });
      }
      onStatusChanged();
      handleDragEnd();
      return;
    }

    if (draggedIndex === null) {
      const externalId = getTaskDragId(e);
      if (externalId) {
        await taskRepo.migrate(externalId, selectedDateKey);
        if (targetSection) {
          await taskRepo.update(externalId, { time_of_day: targetSection });
        }
        onStatusChanged();
      }
      handleDragEnd();
      return;
    }

    const item = streamItems[draggedIndex];
    if (item && item.type === 'task' && targetSection && item.data.time_of_day !== targetSection) {
      await taskRepo.update(item.data.id, { time_of_day: targetSection });
      onStatusChanged();
    }

    reorderItems(draggedIndex, slot);
    handleDragEnd();
  };

  const openComposer = (tod: TimeOfDay) => {
    if (onOpenInlineAdd) onOpenInlineAdd(tod);
    else onOpenAdd?.(tod);
  };

  /** The popup and this row are the same composer; inline just carries less. */
  const renderInlineComposer = (tod: TimeOfDay) => (
    <div className="pb-2.5 pt-1.5">
      <QuickCaptureInput
        variant="inline"
        currentSelectedDateKey={selectedDateKey}
        initialTimeOfDay={tod}
        onItemCreated={() => onStatusChanged()}
        onClose={() => onCloseInlineAdd?.()}
      />
    </div>
  );

  const renderAddRow = (tod: TimeOfDay) => (
    <button
      type="button"
      onClick={() => openComposer(tod)}
      title="افزودن کار"
      className="mb-2 mt-0.5 flex h-8 w-full items-center gap-1.5 rounded-lg px-2 text-[12px] font-medium text-subtle transition-colors hover:bg-foreground/[0.04] hover:text-foreground cursor-pointer"
    >
      <RiAddLine className="size-4 shrink-0" />
      <span>افزودن کار</span>
    </button>
  );

  /* An empty day is just empty: the drop area only draws itself once a card is
     actually dragged over it, so no second, inert box sits under the day's
     one-line summary. The area keeps its height so it stays a drop target. */
  const renderEmptyDayState = () => (
    <div
      onDragEnter={(e) => {
        e.preventDefault();
        dragEnterCountRef.current += 1;
        setIsDragOverEmpty(true);
      }}
      onDragOver={(e) => {
        e.preventDefault();
        e.dataTransfer.dropEffect = 'move';
        if (!isDragOverEmpty) setIsDragOverEmpty(true);
      }}
      onDragLeave={(e) => {
        e.preventDefault();
        dragEnterCountRef.current -= 1;
        if (dragEnterCountRef.current <= 0) {
          dragEnterCountRef.current = 0;
          setIsDragOverEmpty(false);
        }
      }}
      onDrop={(e) => {
        dragEnterCountRef.current = 0;
        setIsDragOverEmpty(false);
        handleDropAtSlot(e, 0);
      }}
      className={`my-2 flex w-auto select-none flex-col items-center justify-center rounded-xl border border-dashed py-8 text-center transition-colors duration-200 ${
        isDragOverEmpty
          ? 'border-border bg-foreground/[0.03]'
          : 'border-transparent bg-transparent'
      }`}
    >
      {isDragOverEmpty ? (
        <p className="text-[12.5px] text-muted-foreground animate-in fade-in duration-150">
          {isToday
            ? 'اینجا رها کن تا کار برای امروز برنامه‌ریزی بشه'
            : 'اینجا رها کن تا کار برای این روز برنامه‌ریزی بشه'}
        </p>
      ) : (
        <span aria-hidden="true" className="h-14" />
      )}
    </div>
  );

  return (
    <div data-day-drop-target className="w-full flex-1 flex flex-col justify-between">
      <div>
        {/* Local data resolves in a few milliseconds, so there is no loading
            skeleton: we render nothing for that instant instead of flashing
            placeholder rows or an empty state. */}
        {isLoading ? (
          <div className="w-full" aria-hidden="true" />
        ) : enableDaySections ? (
          /* 4 Time-of-Day Sections matching Tiimo & TodoView styles */
          <div
            ref={streamContainerRef}
            className="w-full min-h-[70px] space-y-1"
          >
            {TIME_OF_DAY_SECTIONS.map((sec) => {
              const secItems = itemsBySection[sec.key];
              const isComposing = inlineAddSection === sec.key;
              const isOpen =
                isComposing ||
                (sec.key === 'anytime' && !hasAnyItems) ||
                (sectionOverrides[sec.key] ?? secItems.length > 0);
              const activeDragIndex = draggedIndex !== null ? draggedIndex : touchDragIndex;
              const isDraggingActive = activeDragIndex !== null;
              const isSectionDragOver = isDraggingActive && dragOverSection === sec.key;

              return (
                <div
                  key={sec.key}
                  onDragOver={(e) => handleSectionDragOver(e, sec.key)}
                  onDragLeave={(e) => handleSectionDragLeave(e, sec.key)}
                  onDrop={(e) => handleDropOnSection(e, sec.key)}
                  className={`group/section w-full rounded-lg transition-colors duration-150 ${
                    isSectionDragOver ? 'bg-foreground/[0.03]' : ''
                  }`}
                >
                  {/* Section Header: quiet title, count and add action */}
                  <div className="flex items-center justify-between pb-1 pt-3 select-none">
                    <button
                      type="button"
                      onClick={() => setSectionOpen(sec.key, !isOpen)}
                      className="group/sec inline-flex items-center gap-1.5 rounded-sm text-[12px] font-medium text-muted-foreground transition-colors hover:text-foreground"
                    >
                      <span className="tracking-tight">{sec.label}</span>
                      <span className="text-subtle">
                        {toPersianDigits(secItems.length)}
                      </span>
                      <HugeiconsIcon icon={sec.icon} size={14} className="shrink-0 opacity-60" />
                      <ChevronDown
                        className={cn(
                          'size-3.5 opacity-0 transition-[transform,opacity] duration-150',
                          'group-hover/sec:opacity-60 group-focus-visible/sec:opacity-60',
                          !isOpen && 'rotate-90'
                        )}
                      />
                    </button>

                    {secItems.length > 0 && (
                      <button
                        type="button"
                        onClick={() => openComposer(sec.key)}
                        className="flex size-6 items-center justify-center rounded-md text-subtle opacity-0 transition-[opacity,color,background-color] hover:bg-foreground/[0.05] hover:text-foreground focus-visible:opacity-100 group-hover/section:opacity-100"
                        title={`افزودن کار به ${sec.label}`}
                      >
                        <RiAddLine className="size-4" />
                      </button>
                    )}
                  </div>

                  {/* Section Content */}
                  {isOpen && (
                    <div className="w-full flex flex-col">
                      {secItems.length === 0 ? (
                        <div className="pb-1">
                          {isSectionDragOver && <CardDropPreview />}
                          {isComposing
                            ? renderInlineComposer(sec.key)
                            : sec.key === 'anytime' && !hasAnyItems
                            ? renderEmptyDayState()
                            : renderAddRow(sec.key)}
                        </div>
                      ) : (
                        secItems.map((item, itemIdx) => {
                          const idx = streamItems.indexOf(item);
                          const isHtml5Dragging = draggedIndex === idx;
                          const isTouchDragging = touchDragIndex === idx;

                          return (
                            <React.Fragment key={item.id}>
                              <div
                                ref={(el) => {
                                  if (el) {
                                    itemElementsRef.current.set(item.id, el);
                                  } else {
                                    itemElementsRef.current.delete(item.id);
                                  }
                                }}
                                onTouchStart={(e) => handleTouchStart(e, idx)}
                                onTouchMove={handleTouchMove}
                                onTouchEnd={handleTouchEnd}
                                onTouchCancel={handleTouchEnd}
                                onClickCapture={(e) => {
                                  if (justFinishedTouchDragRef.current) {
                                    e.stopPropagation();
                                    e.preventDefault();
                                  }
                                }}
                                onDragOver={(e) => handleItemDragOver(e, idx)}
                                onDrop={(e) => {
                                  const rect = e.currentTarget.getBoundingClientRect();
                                  const isLowerHalf = e.clientY - rect.top > rect.height / 2;
                                  const targetSlot = isLowerHalf ? idx + 1 : idx;
                                  handleDropAtSlot(e, targetSlot, sec.key);
                                }}
                                style={
                                  isTouchDragging
                                    ? {
                                        transform: `translate3d(0, ${touchDeltaY}px, 0) scale(1.03)`,
                                        zIndex: 60,
                                        boxShadow:
                                          '0 20px 35px -8px rgba(0, 0, 0, 0.22), 0 10px 18px -4px rgba(0, 0, 0, 0.12), 0 0 0 1.5px rgba(99, 102, 241, 0.35)',
                                        pointerEvents: 'none',
                                      }
                                    : undefined
                                }
                                className={`relative will-change-transform ${
                                  isTouchDragging
                                    ? 'transition-none select-none ring-2 ring-primary/30 rounded-lg'
                                    : isHtml5Dragging
                                    ? 'opacity-30'
                                    : 'opacity-100 transition-opacity duration-150'
                                }`}
                              >
                                {item.type === 'task' && (
                                  <TaskItemRow
                                    task={item.data}
                                    tagsMap={tagsMap}
                                    currentDateKey={selectedDateKey}
                                    onStatusChanged={onStatusChanged}
                                    onMigrate={onMigrateTask}
                                    draggable
                                    onDragStart={(e) => handleDragStart(e, idx)}
                                    onDragEnd={handleDragEnd}
                                    isNewlyAdded={item.data.id === newlyAddedTaskId}
                                    isLast={itemIdx === secItems.length - 1}
                                    selectable
                                    selectionMode={selectionMode}
                                    selected={selectedIds.has(item.data.id)}
                                    onToggleSelect={toggleSelectTask}
                                  />
                                )}

                                {item.type === 'note' && (
                                  <NoteItemRow
                                    note={item.data}
                                    tagsMap={tagsMap}
                                    onStatusChanged={onStatusChanged}
                                    draggable
                                    onDragStart={(e) => handleDragStart(e, idx)}
                                    onDragEnd={handleDragEnd}
                                    isLast={itemIdx === secItems.length - 1}
                                  />
                                )}

                                {item.type === 'event' && (
                                  <EventItemRow
                                    event={item.data}
                                    onStatusChanged={onStatusChanged}
                                    draggable
                                    onDragStart={(e) => handleDragStart(e, idx)}
                                    onDragEnd={handleDragEnd}
                                    isLast={itemIdx === secItems.length - 1}
                                  />
                                )}
                              </div>

                              {/* پیش‌نمایش خاکستری کارت پس از این ردیف در صورتی که اسلات هدف باشد */}
                              {dropSlotIndex === idx + 1 &&
                                (activeDragIndex === null ||
                                  (activeDragIndex !== idx && activeDragIndex !== idx + 1)) && (
                                  <CardDropPreview />
                                )}
                            </React.Fragment>
                          );
                        })
                      )}

                      {/* The composer lands after the last task of this section. */}
                      {secItems.length > 0 &&
                        (isComposing
                          ? renderInlineComposer(sec.key)
                          : renderAddRow(sec.key))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          /* Flat Unified Stream (when day sectioning is disabled in settings) */
          <div
            ref={streamContainerRef}
            className="w-full min-h-[70px]"
            onDragOver={(e) => {
              e.preventDefault();
              e.dataTransfer.dropEffect = 'move';
              if (dropSlotIndex === null) {
                setDropSlotIndex(streamItems.length);
              }
            }}
            onDragLeave={(e) => {
              if (e.currentTarget.contains(e.relatedTarget as Node)) return;
              setDropSlotIndex(null);
            }}
            onDrop={(e) => {
              const targetSlot = dropSlotIndex !== null ? dropSlotIndex : streamItems.length;
              handleDropAtSlot(e, targetSlot);
            }}
          >
            {(() => {
              const activeDragIndex = draggedIndex !== null ? draggedIndex : touchDragIndex;
              return (
                <>
                  {/* Add task button / inline composer sits at the top of Today's tasks */}
                  {inlineAddSection
                    ? renderInlineComposer(inlineAddSection)
                    : renderAddRow('anytime')}

                  {/* نمایش اسلات در ابتدای لیست اگر اسلات ۰ انتخاب شده باشد */}
                  {hasAnyItems &&
                    dropSlotIndex === 0 &&
                    (activeDragIndex === null || activeDragIndex > 0) && (
                      <CardDropPreview />
                    )}

                  {streamItems.map((item, idx) => {
                    const isHtml5Dragging = draggedIndex === idx;
                    const isTouchDragging = touchDragIndex === idx;

                    return (
                      <React.Fragment key={item.id}>
                        <div
                          ref={(el) => {
                            if (el) {
                              itemElementsRef.current.set(item.id, el);
                            } else {
                              itemElementsRef.current.delete(item.id);
                            }
                          }}
                          onTouchStart={(e) => handleTouchStart(e, idx)}
                          onTouchMove={handleTouchMove}
                          onTouchEnd={handleTouchEnd}
                          onTouchCancel={handleTouchEnd}
                          onClickCapture={(e) => {
                            if (justFinishedTouchDragRef.current) {
                              e.stopPropagation();
                              e.preventDefault();
                            }
                          }}
                          onDragOver={(e) => handleItemDragOver(e, idx)}
                          onDrop={(e) => {
                            const rect = e.currentTarget.getBoundingClientRect();
                            const isLowerHalf = e.clientY - rect.top > rect.height / 2;
                            const targetSlot = isLowerHalf ? idx + 1 : idx;
                            handleDropAtSlot(e, targetSlot);
                          }}
                          style={
                            isTouchDragging
                              ? {
                                  transform: `translate3d(0, ${touchDeltaY}px, 0) scale(1.03)`,
                                  zIndex: 60,
                                  boxShadow:
                                    '0 20px 35px -8px rgba(0, 0, 0, 0.22), 0 10px 18px -4px rgba(0, 0, 0, 0.12), 0 0 0 1.5px rgba(99, 102, 241, 0.35)',
                                  pointerEvents: 'none',
                                }
                              : undefined
                          }
                          className={`relative will-change-transform ${
                            isTouchDragging
                              ? 'transition-none select-none ring-2 ring-primary/30 rounded-lg'
                              : isHtml5Dragging
                              ? 'opacity-30'
                              : 'opacity-100 transition-opacity duration-150'
                          }`}
                        >
                          {item.type === 'task' && (
                            <TaskItemRow
                              task={item.data}
                              tagsMap={tagsMap}
                              currentDateKey={selectedDateKey}
                              onStatusChanged={onStatusChanged}
                              onMigrate={onMigrateTask}
                              draggable
                              onDragStart={(e) => handleDragStart(e, idx)}
                              onDragEnd={handleDragEnd}
                              isNewlyAdded={item.data.id === newlyAddedTaskId}
                              isLast={idx === streamItems.length - 1}
                              selectable
                              selectionMode={selectionMode}
                              selected={selectedIds.has(item.data.id)}
                              onToggleSelect={toggleSelectTask}
                            />
                          )}

                          {item.type === 'note' && (
                            <NoteItemRow
                              note={item.data}
                              tagsMap={tagsMap}
                              onStatusChanged={onStatusChanged}
                              draggable
                              onDragStart={(e) => handleDragStart(e, idx)}
                              onDragEnd={handleDragEnd}
                              isLast={idx === streamItems.length - 1}
                            />
                          )}

                          {item.type === 'event' && (
                            <EventItemRow
                              event={item.data}
                              onStatusChanged={onStatusChanged}
                              draggable
                              onDragStart={(e) => handleDragStart(e, idx)}
                              onDragEnd={handleDragEnd}
                              isLast={idx === streamItems.length - 1}
                            />
                          )}
                        </div>

                        {/* پیش‌نمایش خاکستری کارت پس از این ردیف در صورتی که اسلات هدف باشد */}
                        {dropSlotIndex === idx + 1 &&
                          (activeDragIndex === null ||
                            (activeDragIndex !== idx && activeDragIndex !== idx + 1)) && (
                            <CardDropPreview />
                          )}
                      </React.Fragment>
                    );
                  })}
                </>
              );
            })()}

            {/* Empty day drop area when there are no items and composer is closed */}
            {!hasAnyItems && !inlineAddSection && renderEmptyDayState()}
          </div>
        )}

      </div>

      <BulkTaskActionBar
        selectedTasks={selectedTasks}
        boxes={boxes}
        tags={allTags}
        onDeselectAll={clearSelection}
        onDone={clearSelection}
        onMutated={onStatusChanged}
      />
    </div>
  );
});
