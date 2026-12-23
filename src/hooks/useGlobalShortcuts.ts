import { useEffect } from 'react';

export interface GlobalShortcutOptions {
  /** Single-key shortcuts are off while an overlay or composer owns the keyboard. */
  suspended: boolean;
  onToggleSearch: () => void;
  onOpenSettings: () => void;
  onNewTask: () => void;
  onNewNote: () => void;
  onOpenNewMenu: () => void;
}

/**
 * The one place that owns app-wide keyboard shortcuts.
 *
 *   Ctrl/Cmd + P or K  → search
 *   Ctrl/Cmd + ,       → settings
 *   T (ف)              → new task
 *   N (د)              → new note
 *   / (م)              → new item menu
 */
export function useGlobalShortcuts({
  suspended,
  onToggleSearch,
  onOpenSettings,
  onNewTask,
  onNewNote,
  onOpenNewMenu,
}: GlobalShortcutOptions): void {
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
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
        onOpenSettings();
        return;
      }

      // Search: Ctrl/Cmd + P or K (English and Persian layouts).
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
        onToggleSearch();
        return;
      }

      if (isInput) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;

      const key = e.key.toLowerCase();

      // New task: T or Persian ف (KeyT).
      if (key === 't' || e.key === 'ف' || e.code === 'KeyT') {
        if (!suspended) {
          e.preventDefault();
          onNewTask();
        }
        return;
      }

      // New note: N or Persian د (KeyN).
      if (key === 'n' || e.key === 'د' || e.code === 'KeyN') {
        if (!suspended) {
          e.preventDefault();
          onNewNote();
        }
        return;
      }

      // New item menu: / or Persian م.
      if (key === '/' || e.key === 'م' || e.code === 'Slash') {
        if (!suspended) {
          e.preventDefault();
          onOpenNewMenu();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [suspended, onToggleSearch, onOpenSettings, onNewTask, onNewNote, onOpenNewMenu]);
}
