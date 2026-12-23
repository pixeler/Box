import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { Note, Task } from '@/types/models';
import type { ActiveTab } from '@/lib/router';
import type { SettingsSection } from '@/components/profile/settingsTypes';
import { useAuth } from '@/lib/auth';
import { syncManager, type SyncState } from '@/lib/sync';
import { noteRepo, taskRepo } from '@/repositories';
import { toast } from '@/lib/toast';
import { cn } from '@/lib/utils';
import {
  formatJalaliDisplay,
  formatTaskDateDisplay,
  getJalaliDate,
  getTodayJalaliKey,
  toPersianDigits,
} from '@/lib/jalali';
import { shortcutAria, shortcutLabel } from '@/lib/platform';
import { desktop } from '@/lib/desktop';
import { navigate as navigateRoute, useRoute } from '@/lib/router';
import { CHROME_MENU_Z } from '@/lib/overlayLayer';
import { useNotebook } from '@/components/notebook/NotebookContext';
import { SidebarFolderTree } from './SidebarFolderTree';
import { NoteGlyph } from '@/components/notebook/NoteGlyph';
import { getNoteColorPreset } from '@/components/notebook/noteTheme';
import { getTagColor } from '@/components/tags/tagTheme';
import { useRecentItems, type RecentItem } from '@/hooks/useRecentItems';
import { useSidebarConfig } from '@/lib/appearance';
import {
  Archive,
  ArrowUpDown,
  Bookmark,
  Calendar,
  CalendarRange,
  Check,
  CheckSquare,
  Hash,
  ChevronDown,
  CircleCheck,
  CircleHelp,
  Code,
  Copy,
  Database,
  Ellipsis,
  Files,
  Filter,
  Flame,
  Folder,
  Info,
  LogOut,
  MoreVertical,
  Palette,
  PanelRight,
  Pin,
  PinOff,
  Plus,
  RotateCcw,
  Search,
  Settings,
  SquareCheck,
  SquareText,
  Sun,
  Table2,
  Timer,
  Trash,
  User,
  X,
  type LucideIcon,
} from 'lucide-react';
import { useFocusTimer } from '@/components/focus/FocusTimerContext';
import { formatCountdown } from '@/components/focus/format';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from '@/components/ui/context-menu';
import { Tooltip } from '@/components/ui/tooltip';
import {
  RiArrowLeftSLine,
  RiArrowRightSLine,
  RiLineChartLine,
  RiLoginBoxLine,
} from '@remixicon/react';

export interface SidebarProps {
  activeTab: ActiveTab;
  compact?: boolean;
  canCollapse?: boolean;
  onToggleCollapsed?: () => void;
  onTabChange: (tab: ActiveTab) => void;
  onOpenAdd: () => void;
  onOpenNote: () => void;
  onOpenSearch?: () => void;
  onOpenSettings: (section?: SettingsSection) => void;
  onOpenAuth: () => void;
  onOpenTask: (task: Task) => void;
  /** False on desktop, where the window titlebar owns history and the toggle. */
  showNavControls?: boolean;
  /** Browser-style history, kept in the sidebar next to the collapse button. */
  canGoBack: boolean;
  canGoForward: boolean;
  onBack: () => void;
  onForward: () => void;
  /** Called after a navigation action, so the mobile sheet can close itself. */
  onNavigate?: () => void;
  /** Only supplied inside the mobile sheet. */
  onClose?: () => void;
}

const NAV_ITEMS = [
  {
    id: 'day' as const,
    label: 'امروز',
    icon: Sun,
    activeIcon: Sun,
    match: ['day'] as ActiveTab[],
  },
  {
    id: 'tasks' as const,
    label: 'کارها',
    icon: CheckSquare,
    activeIcon: CheckSquare,
    match: ['tasks'] as ActiveTab[],
  },
];

const TOOL_ITEMS = [{ id: 'focus' as const, label: 'تمرکز', icon: Timer }];

/** Live countdown next to the focus entry, so the timer is visible from any tab. */
const FocusSidebarBadge: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  const { timerState, remainingSeconds } = useFocusTimer();
  if (timerState !== 'running' && timerState !== 'paused') return null;

  const running = timerState === 'running';

  if (compact) {
    return (
      <span
        className={cn(
          'flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[9px] font-semibold leading-none tabular-nums text-white shadow-xs',
          running ? 'bg-success' : 'bg-warning'
        )}
      >
        {toPersianDigits(Math.max(1, Math.ceil(remainingSeconds / 60)))}
      </span>
    );
  }

  return (
    <span
      className={cn(
        'rounded-md px-1.5 py-0.5 text-[10px] font-semibold leading-none tabular-nums',
        running ? 'bg-success/15 text-success' : 'bg-warning/15 text-warning'
      )}
    >
      {formatCountdown(remainingSeconds)}
    </span>
  );
};

const RECENT_SORTS = [
  { id: 'recent' as const, label: 'آخرین تغییر' },
  { id: 'created' as const, label: 'تاریخ ایجاد' },
  { id: 'title' as const, label: 'عنوان' },
];

type RecentSort = (typeof RECENT_SORTS)[number]['id'];

const formatCreatedDate = (timestamp: number): string => {
  if (!timestamp) return 'تاریخ نامشخص';
  try {
    return formatJalaliDisplay(getJalaliDate(new Date(timestamp)));
  } catch {
    return 'تاریخ نامشخص';
  }
};

/** Compact Antigravity-style trailing timestamp (e.g. ۲س، ۹ر، ۳م). */
const formatCompactAge = (timestamp: number): string => {
  if (!timestamp) return '';
  const diffSec = Math.max(0, Math.floor((Date.now() - timestamp) / 1000));
  if (diffSec < 60) return 'الان';
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${toPersianDigits(mins)}د`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${toPersianDigits(hours)}س`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${toPersianDigits(days)}ر`;
  const months = Math.floor(days / 30);
  if (months < 12) return `${toPersianDigits(months)}م`;
  const years = Math.floor(months / 12);
  return `${toPersianDigits(years)}سال`;
};

/** Smooth GPU-friendly collapsible region for sidebar sections. */
const SmoothCollapse: React.FC<{
  open: boolean;
  id?: string;
  className?: string;
  children: React.ReactNode;
}> = ({ open, id, className, children }) => (
  <div id={id} data-open={open ? 'true' : 'false'} className={cn('sidebar-collapse', className)}>
    <div className="sidebar-collapse-inner">{children}</div>
  </div>
);

const Shortcut: React.FC<{ children: React.ReactNode; className?: string }> = ({
  children,
  className,
}) => (
  <kbd
    dir="ltr"
    className={cn(
      'inline-flex h-5 min-w-5 items-center justify-center rounded-[5px] border border-border/70 bg-background/30 px-1.5 font-sans text-[10px] font-medium leading-none text-subtle',
      className
    )}
  >
    {children}
  </kbd>
);

const plainSnippet = (body?: string): string => {
  if (!body) return '';
  const text = body
    .replace(/<[^>]*>/g, ' ')
    .replace(/[#*_>`|]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return text.length > 110 ? `${text.slice(0, 110).trim()}…` : text;
};

const RecentPreview: React.FC<{
  item: RecentItem;
  anchor: { top: number; right: number };
  closing?: boolean;
  relativeTime: (timestamp: number) => string;
  folderPath?: string;
}> = ({ item, anchor, closing = false, relativeTime, folderPath }) => {
  if (typeof document === 'undefined') return null;

  const TypeIcon = item.type === 'note' ? SquareText : SquareCheck;
  const typeLabel = item.type === 'note' ? 'یادداشت' : 'کار';
  const noteSnippet = item.type === 'note' ? plainSnippet(item.note.body) : '';
  const dueLabel =
    item.type === 'task'
      ? formatTaskDateDisplay(
          item.task.due_date,
          getTodayJalaliKey(),
          true,
          item.task.due_time,
          item.task.duration_minutes
        ) || 'بدون موعد'
      : '';
  const statusLabel =
    item.type === 'task' ? (item.task.status === 'done' ? 'انجام‌شده' : 'باز') : '';

  return createPortal(
    <div
      data-state={closing ? 'closed' : 'open'}
      style={{ position: 'fixed', top: anchor.top, right: anchor.right, width: 296, zIndex: 40 }}
      className="recent-preview-card pointer-events-none rounded-[10px] border border-border/80 bg-popover p-3 text-popover-foreground shadow-2xl"
      aria-hidden="true"
    >
      <div className="flex items-center gap-1.5 text-[11px] text-subtle">
        <TypeIcon className="size-3.5" />
        <span>{typeLabel}</span>
      </div>
      {item.type === 'note' && (
        <div
          className="mt-1 flex items-center gap-1 text-[10.5px] leading-4 text-subtle"
          title={folderPath || 'بدون پوشه'}
        >
          <Folder className="size-3 shrink-0" />
          <span className="truncate">{folderPath || 'بدون پوشه'}</span>
        </div>
      )}

      <p className="mt-1.5 line-clamp-2 text-[13px] font-medium leading-6 text-foreground">
        {item.title}
      </p>

      {item.type === 'note' ? (
        <p className="mt-1.5 line-clamp-2 text-[12px] leading-6 text-muted-foreground">
          {noteSnippet || 'این یادداشت هنوز متنی ندارد.'}
        </p>
      ) : (
        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] leading-5 text-muted-foreground">
          <span>موعد: {dueLabel}</span>
          <span>وضعیت: {statusLabel}</span>
        </div>
      )}

      <p className="mt-2 text-[11px] leading-5 text-muted-foreground">
        ایجاد: {formatCreatedDate(item.createdAt)}
        {item.createdAt > 0 && <> · {relativeTime(item.createdAt)}</>}
      </p>
    </div>,
    document.body
  );
};

const RecentRow: React.FC<{
  item: RecentItem;
  relativeTime: (timestamp: number) => string;
  folderPath?: string;
  onOpenTask: (task: Task) => void;
  onOpenNote: (note: Note) => void;
  onNavigate?: () => void;
  refresh: () => Promise<void>;
}> = ({ item, relativeTime, folderPath, onOpenTask, onOpenNote, onNavigate, refresh }) => {
  const [preview, setPreview] = useState<{ top: number; right: number } | null>(null);
  const [previewClosing, setPreviewClosing] = useState(false);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [contextOpen, setContextOpen] = useState(false);
  const hoverTimer = useRef<number | null>(null);
  const closeTimer = useRef<number | null>(null);

  const menuActive = dropdownOpen || contextOpen;
  const TypeIcon = item.type === 'note' ? SquareText : SquareCheck;
  const noteGlyph = item.type === 'note' ? item.note.icon : undefined;
  const noteColor =
    item.type === 'note' && item.note.color && item.note.color !== 'default'
      ? getNoteColorPreset(item.note.color, 0)
      : null;
  const title = item.title;
  const compactAge = formatCompactAge(item.timestamp);

  const clearPreview = (instant = false) => {
    if (hoverTimer.current) {
      window.clearTimeout(hoverTimer.current);
      hoverTimer.current = null;
    }
    if (closeTimer.current) {
      window.clearTimeout(closeTimer.current);
      closeTimer.current = null;
    }
    if (instant || !preview) {
      setPreviewClosing(false);
      setPreview(null);
      return;
    }
    setPreviewClosing(true);
    closeTimer.current = window.setTimeout(() => {
      setPreview(null);
      setPreviewClosing(false);
      closeTimer.current = null;
    }, 110);
  };

  const showPreview = (element: HTMLElement) => {
    if (menuActive) return;
    if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;

    if (closeTimer.current) {
      window.clearTimeout(closeTimer.current);
      closeTimer.current = null;
    }
    setPreviewClosing(false);

    const rect = element.getBoundingClientRect();
    const top = Math.max(12, Math.min(rect.top - 10, window.innerHeight - 165));
    const right = Math.max(12, window.innerWidth - rect.left + 8);

    if (hoverTimer.current) window.clearTimeout(hoverTimer.current);
    hoverTimer.current = window.setTimeout(() => setPreview({ top, right }), 240);
  };

  useEffect(() => {
    if (!preview) return;
    const hide = () => {
      setPreviewClosing(false);
      setPreview(null);
    };
    window.addEventListener('scroll', hide, true);
    window.addEventListener('resize', hide);
    return () => {
      window.removeEventListener('scroll', hide, true);
      window.removeEventListener('resize', hide);
    };
  }, [preview]);

  useEffect(
    () => () => {
      if (hoverTimer.current) window.clearTimeout(hoverTimer.current);
      if (closeTimer.current) window.clearTimeout(closeTimer.current);
    },
    []
  );

  const openItem = () => {
    if (item.type === 'note') onOpenNote(item.note);
    else onOpenTask(item.task);
    onNavigate?.();
  };

  const togglePin = async () => {
    try {
      if (item.type === 'note') {
        await noteRepo.update(item.note.id, { pinned: !item.note.pinned });
        toast.show(item.note.pinned ? 'از سنجاق خارج شد' : 'سنجاق شد');
      } else {
        await taskRepo.update(item.task.id, { pinned: !item.task.pinned });
        toast.show(item.task.pinned ? 'از سنجاق خارج شد' : 'سنجاق شد');
      }
      await refresh();
      clearPreview(true);
    } catch (error) {
      console.error('Failed to toggle pin:', error);
      toast.error('تغییر وضعیت سنجاق انجام نشد');
    }
  };

  const toggleTaskDone = async () => {
    if (item.type !== 'task') return;
    try {
      const updated = await taskRepo.toggleDone(item.task.id);
      toast.show(updated.status === 'done' ? 'کار انجام شد' : 'کار به حالت باز برگشت');
      await refresh();
      clearPreview(true);
    } catch (error) {
      console.error('Failed to toggle task:', error);
      toast.error('تغییر وضعیت کار انجام نشد');
    }
  };

  const copyTitle = async () => {
    try {
      await navigator.clipboard.writeText(title);
      toast.show('عنوان کپی شد');
    } catch {
      toast.error('کپی عنوان انجام نشد');
    }
  };

  const duplicateItem = async () => {
    try {
      if (item.type === 'note') await noteRepo.duplicate(item.note.id);
      else await taskRepo.duplicate(item.task.id);
      toast.show('یک نسخهٔ کپی ساخته شد');
      await refresh();
      clearPreview(true);
    } catch (error) {
      console.error('Failed to duplicate the item:', error);
      toast.error('تکثیر انجام نشد');
    }
  };

  const deleteItem = async () => {
    try {
      if (item.type === 'note') await noteRepo.softDelete(item.note.id);
      else await taskRepo.softDelete(item.task.id);
      toast.show(item.type === 'note' ? 'یادداشت حذف شد' : 'کار حذف شد');
      await refresh();
      clearPreview(true);
    } catch (error) {
      console.error('Failed to delete the item:', error);
      toast.error('حذف انجام نشد');
    }
  };

  const pinned = item.type === 'note' ? item.note.pinned : item.task.pinned;

  return (
    <ContextMenu
      onOpenChange={(open) => {
        setContextOpen(open);
        if (open) clearPreview(true);
      }}
    >
      <ContextMenuTrigger asChild>
        <div
          data-menu-open={menuActive ? 'true' : undefined}
          onMouseEnter={(event) => showPreview(event.currentTarget)}
          onMouseLeave={() => clearPreview(false)}
          onFocus={(event) => {
            if (event.target === event.currentTarget) showPreview(event.currentTarget);
          }}
          onBlur={() => clearPreview(false)}
          className={cn(
            'sidebar-item-row group/recent relative flex h-8 w-full min-w-0 items-center gap-1 rounded-[7px] px-1.5 transition-colors hover:bg-foreground/[0.055] focus-within:bg-foreground/[0.055]',
            menuActive && 'bg-foreground/[0.07]'
          )}
        >
          <button
            type="button"
            onClick={openItem}
            className="flex h-full min-w-0 flex-1 items-center gap-2 rounded-sm text-right outline-none"
          >
            <span
              aria-hidden="true"
              className="flex size-5 shrink-0 items-center justify-center"
            >
              {/* The colour is a soft tint behind the glyph, tight enough that the
                  title stays in line with every other row. */}
              <span
                className={
                  noteColor
                    ? 'flex size-[18px] items-center justify-center rounded-[5px]'
                    : 'flex items-center justify-center'
                }
                style={noteColor ? { backgroundColor: `${noteColor.dot}26` } : undefined}
              >
                {noteGlyph ? (
                  <NoteGlyph icon={noteGlyph} className="size-3.5" emojiClassName="text-[11.5px]" />
                ) : (
                  <TypeIcon className="size-[15px] shrink-0 text-subtle transition-colors group-hover/recent:text-muted-foreground" />
                )}
              </span>
            </span>
            <span
              className={cn(
                'min-w-0 flex-1 truncate text-[13px] leading-5 transition-colors',
                menuActive
                  ? 'text-foreground'
                  : 'text-muted-foreground group-hover/recent:text-foreground'
              )}
            >
              {title}
            </span>
          </button>

          {compactAge && (
            <span
              aria-hidden="true"
              className={cn(
                'sidebar-row-meta shrink-0 ps-1 text-[11px] tabular-nums text-subtle transition-opacity duration-150',
                menuActive
                  ? 'opacity-0'
                  : 'max-md:hidden md:opacity-100 md:group-hover/recent:opacity-0 md:group-focus-within/recent:opacity-0'
              )}
            >
              {compactAge}
            </span>
          )}

          <div
            className={cn(
              'sidebar-row-actions absolute inset-y-0 left-1 flex items-center gap-0.5 ps-4 transition-[opacity,transform] duration-150',
              menuActive
                ? 'pointer-events-auto translate-x-0 opacity-100'
                : 'max-md:pointer-events-auto max-md:opacity-100 md:pointer-events-none md:translate-x-1 md:opacity-0 md:group-hover/recent:pointer-events-auto md:group-hover/recent:translate-x-0 md:group-hover/recent:opacity-100 md:group-focus-within/recent:pointer-events-auto md:group-focus-within/recent:translate-x-0 md:group-focus-within/recent:opacity-100'
            )}
          >
            <Tooltip content={pinned ? 'برداشتن سنجاق' : 'سنجاق کردن'} side="top" sideOffset={6}>
              <button
                type="button"
                aria-label={pinned ? 'برداشتن سنجاق' : 'سنجاق کردن'}
                onClick={(event) => {
                  event.stopPropagation();
                  void togglePin();
                }}
                onPointerDown={(event) => event.stopPropagation()}
                className={cn(
                  'sidebar-row-icon-btn flex size-6 shrink-0 items-center justify-center rounded-[5px] transition-colors hover:bg-foreground/[0.09] hover:text-foreground',
                  pinned ? 'text-foreground/85' : 'text-subtle'
                )}
              >
                {pinned ? (
                  <PinOff className="size-[13.5px]" />
                ) : (
                  <Pin className="size-[13.5px]" />
                )}
              </button>
            </Tooltip>

            <DropdownMenu
              open={dropdownOpen}
              onOpenChange={(open) => {
                setDropdownOpen(open);
                if (open) clearPreview(true);
              }}
            >
              <DropdownMenuTrigger asChild>
                <Tooltip content="گزینه‌ها" side="top" sideOffset={6} disabled={dropdownOpen}>
                  <button
                    type="button"
                    aria-label="گزینه‌های این مورد"
                    onClick={(event) => event.stopPropagation()}
                    onPointerDown={(event) => event.stopPropagation()}
                    className={cn(
                      'sidebar-row-icon-btn flex size-6 shrink-0 items-center justify-center rounded-[5px] text-subtle transition-colors hover:bg-foreground/[0.09] hover:text-foreground',
                      dropdownOpen && 'bg-foreground/[0.09] text-foreground'
                    )}
                  >
                    <MoreVertical className="size-[14px]" />
                  </button>
                </Tooltip>
              </DropdownMenuTrigger>

              <DropdownMenuContent
                align="end"
                sideOffset={6}
                className="w-48 p-1"
                style={{ zIndex: CHROME_MENU_Z }}
              >
                <DropdownMenuItem onSelect={openItem}>
                  <TypeIcon className="size-3.5 text-subtle" />
                  <span>باز کردن</span>
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => void togglePin()}>
                  {pinned ? (
                    <PinOff className="size-3.5 text-subtle" />
                  ) : (
                    <Pin className="size-3.5 text-subtle" />
                  )}
                  <span>{pinned ? 'برداشتن سنجاق' : 'سنجاق کردن'}</span>
                </DropdownMenuItem>
                {item.type === 'task' && (
                  <DropdownMenuItem onSelect={() => void toggleTaskDone()}>
                    <CircleCheck className="size-3.5 text-subtle" />
                    <span>{item.task.status === 'done' ? 'برگرداندن به انجام‌نشده' : 'علامت انجام‌شده'}</span>
                  </DropdownMenuItem>
                )}
                <DropdownMenuItem onSelect={() => void copyTitle()}>
                  <Copy className="size-3.5 text-subtle" />
                  <span>کپی عنوان</span>
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => void duplicateItem()}>
                  <Files className="size-3.5 text-subtle" />
                  <span>تکثیر</span>
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onSelect={() => void deleteItem()}
                  variant="destructive"
                >
                  <Trash className="size-3.5" />
                  <span>{item.type === 'note' ? 'حذف یادداشت' : 'حذف کار'}</span>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>

          {preview && (
            <RecentPreview
              item={item}
              anchor={preview}
              closing={previewClosing}
              relativeTime={relativeTime}
              folderPath={folderPath}
            />
          )}
        </div>
      </ContextMenuTrigger>

      <ContextMenuContent className="w-48 p-1" style={{ zIndex: CHROME_MENU_Z }}>
        <ContextMenuItem onSelect={openItem}>
          <TypeIcon className="size-3.5 text-subtle" />
          <span>باز کردن</span>
        </ContextMenuItem>
        <ContextMenuItem onSelect={() => void togglePin()}>
          {pinned ? (
            <PinOff className="size-3.5 text-subtle" />
          ) : (
            <Pin className="size-3.5 text-subtle" />
          )}
          <span>{pinned ? 'برداشتن سنجاق' : 'سنجاق کردن'}</span>
        </ContextMenuItem>
        {item.type === 'task' && (
          <ContextMenuItem onSelect={() => void toggleTaskDone()}>
            <CircleCheck className="size-3.5 text-subtle" />
            <span>{item.task.status === 'done' ? 'برگرداندن به انجام‌نشده' : 'علامت انجام‌شده'}</span>
          </ContextMenuItem>
        )}
        <ContextMenuItem onSelect={() => void copyTitle()}>
          <Copy className="size-3.5 text-subtle" />
          <span>کپی عنوان</span>
        </ContextMenuItem>
        <ContextMenuItem onSelect={() => void duplicateItem()}>
          <Files className="size-3.5 text-subtle" />
          <span>تکثیر</span>
        </ContextMenuItem>
        <ContextMenuSeparator />
        <ContextMenuItem
          onSelect={() => void deleteItem()}
          variant="destructive"
        >
          <Trash className="size-3.5" />
          <span>{item.type === 'note' ? 'حذف یادداشت' : 'حذف کار'}</span>
        </ContextMenuItem>
      </ContextMenuContent>
    </ContextMenu>
  );
};

const AccountMenu: React.FC<{
  compact: boolean;
  onOpenSettings: (section?: SettingsSection) => void;
  onOpenAuth: () => void;
  onOpenTags: () => void;
}> = ({ compact, onOpenSettings, onOpenAuth, onOpenTags }) => {
  const { user, signOut } = useAuth();
  const settingsShortcut = shortcutLabel(',');
  const [avatarError, setAvatarError] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [syncState, setSyncState] = useState<SyncState>(() => syncManager.getState().state);
  const [syncErrorMessage, setSyncErrorMessage] = useState<string | null>(() => syncManager.getState().message || null);
  const [lastSyncLabel, setLastSyncLabel] = useState<string>(() => syncManager.getFormattedLastSync());
  const [online, setOnline] = useState<boolean>(() => (typeof navigator !== 'undefined' ? navigator.onLine : true));

  useEffect(() => {
    const unsub = syncManager.subscribe(() => {
      const current = syncManager.getState();
      setSyncState(current.state);
      setSyncErrorMessage(current.message || null);
      setLastSyncLabel(syncManager.getFormattedLastSync());
    });
    const onOnline = () => setOnline(true);
    const onOffline = () => setOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    const interval = window.setInterval(() => {
      setLastSyncLabel(syncManager.getFormattedLastSync());
    }, 60000);
    return () => {
      unsub();
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      window.clearInterval(interval);
    };
  }, []);

  const avatarUrl = user?.user_metadata?.avatar_url || null;
  const displayName: string =
    user?.user_metadata?.full_name ||
    user?.user_metadata?.name ||
    user?.email?.split('@')[0] ||
    'مهمان';

  const handleLogout = async () => {
    const { error } = await signOut();
    if (error) toast.error('خروج از حساب انجام نشد');
    else toast.show('از حساب خارج شدی');
  };

  const syncFailed = !online || syncState === 'error' || syncState === 'table_missing';

  const syncLabel = !online
    ? 'آفلاین'
    : syncState === 'syncing'
    ? 'در حال همگام‌سازی'
    : syncState === 'error' || syncState === 'table_missing'
    ? 'همگام‌سازی ناموفق'
    : user
    ? `همگام‌سازی ${lastSyncLabel}`
    : 'همگام‌سازی نشده';

  return (
    <div className="relative">
    <DropdownMenu open={menuOpen} onOpenChange={setMenuOpen}>
      <DropdownMenuTrigger asChild>
        <Tooltip content={displayName} side="left" sideOffset={10} disabled={!compact || menuOpen}>
          <button
            type="button"
            aria-label="منوی حساب کاربری"
            className={cn(
              'group relative flex w-full items-center rounded-[7px] text-right transition-colors hover:bg-foreground/[0.055] focus-visible:bg-foreground/[0.055] group/account',
              compact ? 'h-10 justify-center' : 'h-11 gap-2.5 px-2'
            )}
          >
            <span className="flex size-7 shrink-0 items-center justify-center overflow-hidden rounded-full bg-secondary">
              {!avatarError && avatarUrl ? (
                <img
                  src={avatarUrl}
                  alt=""
                  className="size-full object-cover"
                  onError={() => setAvatarError(true)}
                />
              ) : (
                <User className="size-4 text-muted-foreground" />
              )}
            </span>

            {!compact && (
              <>
                <div className="flex min-w-0 flex-1 flex-col items-start text-right">
                  <span className="truncate text-[13px] font-medium leading-5 text-foreground">
                    {displayName}
                  </span>
                  <span
                    title={syncErrorMessage || undefined}
                    className={cn(
                      'flex min-w-0 items-center gap-1.5 truncate text-[11px] leading-4',
                      !online || syncState === 'error' || syncState === 'table_missing'
                        ? 'text-amber-600 dark:text-amber-400'
                        : 'text-subtle'
                    )}
                  >
                    {(!online || syncState === 'error' || syncState === 'table_missing') && (
                      <span className="size-1.5 shrink-0 rounded-full bg-current" aria-hidden="true" />
                    )}
                    <span className="truncate">{syncLabel}</span>
                  </span>
                </div>
                {!syncFailed && (
                  <ChevronDown className="size-3.5 shrink-0 text-subtle transition-transform duration-150 group-data-[state=open]/account:rotate-180" />
                )}
              </>
            )}
          </button>
        </Tooltip>
      </DropdownMenuTrigger>

      <DropdownMenuContent
        side="top"
        align="start"
        sideOffset={8}
        className="w-[286px] p-1.5"
        style={{ zIndex: CHROME_MENU_Z }}
      >
        <div className="flex items-start justify-between gap-3 px-2 py-1.5">
          <div className="min-w-0">
            <p className="truncate text-[11px] text-subtle">{user?.email || 'حساب مهمان'}</p>
            <p className="mt-0.5 truncate text-[13px] font-medium text-foreground">{displayName}</p>
          </div>
          {!user && (
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                onOpenAuth();
              }}
              className="mt-0.5 shrink-0 rounded-full border border-border/70 px-2.5 py-1 text-[10.5px] font-medium text-foreground transition-colors hover:bg-secondary"
            >
              ورود / ثبت‌نام
            </button>
          )}
        </div>
        {syncErrorMessage && (syncState === 'error' || syncState === 'table_missing') && (
          <div className="mx-1.5 mb-1.5 rounded-md border border-amber-500/30 bg-amber-500/10 px-2.5 py-1.5 text-[11px] leading-4 text-amber-600 dark:text-amber-400">
            <div className="font-medium">خطای همگام‌سازی</div>
            <div dir="ltr" className="mt-0.5 truncate text-left font-mono text-[10px] opacity-90">
              {syncErrorMessage}
            </div>
          </div>
        )}

        <DropdownMenuSeparator />

        <DropdownMenuItem
          aria-keyshortcuts={shortcutAria(',')}
          onSelect={() => onOpenSettings('main')}
        >
          <Settings className="size-4 text-subtle" />
          <span className="flex-1">تنظیمات</span>
          <Shortcut>{settingsShortcut}</Shortcut>
        </DropdownMenuItem>

        {/* The review is a ritual, so it sits next to settings rather than in
            the "other" submenu. */}
        <DropdownMenuItem
          onSelect={() => {
            window.dispatchEvent(new CustomEvent('box:open-review'));
          }}
        >
          <RiLineChartLine className="size-4 text-subtle" />
          <span className="flex-1">مرور و گزارش</span>
        </DropdownMenuItem>
        <DropdownMenuItem
          onSelect={() => {
            navigateRoute({ tab: 'archive', folderId: null, noteId: null, section: null });
          }}
        >
          <Archive className="size-4 text-subtle" />
          <span className="flex-1">بایگانی</span>
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={onOpenTags}>
          <Hash className="size-4 text-subtle" />
          <span className="flex-1">برچسب‌ها</span>
        </DropdownMenuItem>
        {/* Two everyday entries stay here; everything else — including the
            desktop-only tools — lives one level down. */}
        <DropdownMenuSub>
          <DropdownMenuSubTrigger>
            <Ellipsis className="size-4 text-subtle" />
            <span>سایر</span>
          </DropdownMenuSubTrigger>
          <DropdownMenuSubContent className="min-w-52" style={{ zIndex: CHROME_MENU_Z + 1 }}>
            <DropdownMenuItem onSelect={() => onOpenSettings('theme')}>
              <Palette className="size-4 text-subtle" />
              <span>تم و ظاهر</span>
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => onOpenSettings('backup')}>
              <Database className="size-4 text-subtle" />
              <span>پشتیبان‌گیری و داده</span>
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => onOpenSettings('feedback')}>
              <CircleHelp className="size-4 text-subtle" />
              <span>راهنما و بازخورد</span>
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => onOpenSettings('about')}>
              <Info className="size-4 text-subtle" />
              <span>درباره جعبه</span>
            </DropdownMenuItem>
            {desktop && (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  aria-keyshortcuts="Control+Shift+I"
                  onSelect={() => desktop?.toggleDevTools?.()}
                >
                  <Code className="size-4 text-subtle" />
                  <span className="flex-1">ابزار برنامه‌نویسان</span>
                  <Shortcut>Ctrl+Shift+I</Shortcut>
                </DropdownMenuItem>
              </>
            )}
          </DropdownMenuSubContent>
        </DropdownMenuSub>

        <DropdownMenuSeparator />

        {user ? (
          <DropdownMenuItem
            onSelect={() => void handleLogout()}
            className="text-destructive focus:bg-destructive/10 focus:text-destructive"
          >
            <LogOut className="size-4" />
            <span>خروج از حساب</span>
          </DropdownMenuItem>
        ) : (
          <DropdownMenuItem onSelect={onOpenAuth}>
            <RiLoginBoxLine className="size-4 text-subtle" />
            <span>ورود به حساب</span>
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>

    {syncFailed && (
      <button
        type="button"
        onClick={() => void syncManager.performSync()}
        title="تلاش مجدد برای همگام‌سازی"
        aria-label="تلاش مجدد برای همگام‌سازی"
        className={cn(
          'absolute flex items-center justify-center rounded-md text-amber-600 transition-colors hover:bg-foreground/[0.07] hover:text-amber-700 dark:text-amber-400 dark:hover:text-amber-300',
          compact ? 'left-0 top-0 size-4' : 'left-0 top-1/2 size-6 -translate-y-1/2'
        )}
      >
        <RotateCcw className={compact ? 'size-3' : 'size-3.5'} />
      </button>
    )}
    </div>
  );
};

/**
 * The primary navigation. The same component is rendered in the desktop
 * sidebar and inside the mobile sheet; compact mode is the tablet icon rail and
 * the collapsed desktop state.
 */
export const Sidebar: React.FC<SidebarProps> = ({
  activeTab,
  compact = false,
  canCollapse = false,
  onToggleCollapsed,
  onTabChange,
  onOpenAdd,
  onOpenNote,
  onOpenSearch,
  onOpenSettings,
  onOpenAuth,
  onOpenTask,
  showNavControls = true,
  canGoBack,
  canGoForward,
  onBack,
  onForward,
  onNavigate,
  onClose,
}) => {
  const collapseShortcut = shortcutLabel('B');
  const [sidebarConfig] = useSidebarConfig();
  const { route } = useRoute();
  const section = route.section ?? null;
  const {
    boxes,
    tagsMap,
    setCurrentFolderId,
    openNoteInPage,
  } = useNotebook();
  const {
    items: recentItems,
    pinnedItems,
    isLoading: recentsLoading,
    relativeTime,
    refresh,
  } = useRecentItems(20);
  const [notesOpen, setNotesOpen] = useState(activeTab === 'notebook');
  const [newMenuOpen, setNewMenuOpen] = useState(false);
  const [pinnedExpanded, setPinnedExpanded] = useState(true);
  const [recentsExpanded, setRecentsExpanded] = useState(true);
  const [recentsOpen, setRecentsOpen] = useState(false);
  const [recentsQuery, setRecentsQuery] = useState('');
  const [recentsSort, setRecentsSort] = useState<RecentSort>('recent');

  useEffect(() => {
    if (activeTab === 'notebook') setNotesOpen(true);
  }, [activeTab]);

  // Global N (or Persian د) / "/" opens the «جدید» menu in the sidebar.
  useEffect(() => {
    const openNewMenu = () => setNewMenuOpen(true);
    window.addEventListener('box:open-new-menu', openNewMenu);
    return () => window.removeEventListener('box:open-new-menu', openNewMenu);
  }, []);

  const navigate = (tab: ActiveTab) => {
    onTabChange(tab);
    onNavigate?.();
  };

  const visibleRecents = useMemo(() => {
    const query = recentsQuery.trim().toLocaleLowerCase('fa');
    const filtered = query
      ? recentItems.filter((item) => item.title.toLocaleLowerCase('fa').includes(query))
      : recentItems;

    return [...filtered]
      .sort((a, b) => {
        if (recentsSort === 'title') return a.title.localeCompare(b.title, 'fa');
        if (recentsSort === 'created') return b.createdAt - a.createdAt;
        return b.timestamp - a.timestamp;
      })
      .slice(0, 10);
  }, [recentItems, recentsQuery, recentsSort]);

  const boxesById = useMemo(() => new Map(boxes.map((box) => [box.id, box])), [boxes]);

  const pinnedTags = useMemo(
    () =>
      Object.values(tagsMap)
        .filter((tag) => Boolean(tag.pinned))
        .sort((a, b) => a.name.localeCompare(b.name, 'fa')),
    [tagsMap]
  );

  const folderPathFor = (note: Note): string => {
    if (!note.box_id) return 'بدون پوشه';
    const chain: string[] = [];
    const seen = new Set<string>();
    let cursor = boxesById.get(note.box_id);

    while (cursor && !seen.has(cursor.id)) {
      seen.add(cursor.id);
      chain.unshift(cursor.title);
      cursor = cursor.parent_id ? boxesById.get(cursor.parent_id) : undefined;
    }

    return chain.length ? chain.join(' / ') : 'بدون پوشه';
  };

  const openNote = (note: Note) => {
    onTabChange('notebook');
    setCurrentFolderId(note.box_id ?? null);
    openNoteInPage(note);
    onNavigate?.();
  };

  const renderRecentItem = (item: RecentItem) => (
    <RecentRow
      key={`${item.type}-${item.id}`}
      item={item}
      relativeTime={relativeTime}
      folderPath={item.type === 'note' ? folderPathFor(item.note) : ''}
      onOpenTask={onOpenTask}
      onOpenNote={openNote}
      onNavigate={onNavigate}
      refresh={refresh}
    />
  );

  const closeRecentsSearch = () => {
    setRecentsOpen(false);
    setRecentsQuery('');
  };

  const toggleRecents = () => {
    setRecentsExpanded((expanded) => {
      const next = !expanded;
      if (!next) closeRecentsSearch();
      return next;
    });
  };

  // The sidebar's scrollbar is invisible until the list is actually scrolling.
  const [isSidebarScrolling, setIsSidebarScrolling] = useState(false);
  const scrollbarTimer = useRef<number | null>(null);
  useEffect(
    () => () => {
      if (scrollbarTimer.current) window.clearTimeout(scrollbarTimer.current);
    },
    []
  );

  const handleSidebarScroll = () => {
    setIsSidebarScrolling(true);
    if (scrollbarTimer.current) window.clearTimeout(scrollbarTimer.current);
    scrollbarTimer.current = window.setTimeout(() => setIsSidebarScrolling(false), 700);
  };

  return (
    <aside
      className={cn(
        'flex h-full w-full flex-col bg-sidebar px-2 pb-2 pt-2 text-sidebar-foreground [&_svg]:stroke-[1.75]',
        compact ? 'overflow-visible' : 'overflow-hidden'
      )}
      aria-label="ناوبری اصلی"
    >
      {/* Everything except the account row scrolls; the account stays pinned. */}
      <div
        onScroll={compact ? undefined : handleSidebarScroll}
        className={cn(
          'flex min-h-0 flex-1 flex-col',
          compact
            ? 'overflow-visible'
            : cn(
                'sidebar-scroll overflow-y-auto overflow-x-hidden',
                isSidebarScrolling && 'is-scrolling'
              )
        )}
      >
      <div
        className={cn(
          'flex h-10 shrink-0 items-center',
          compact ? 'justify-center' : 'justify-between gap-2 pe-0.5'
        )}
      >
        {canCollapse && compact && onToggleCollapsed ? (
          <Tooltip content="باز کردن منو" shortcut={collapseShortcut} side="left" sideOffset={10}>
            <button
              type="button"
              onClick={onToggleCollapsed}
              aria-label="باز کردن منو"
              aria-keyshortcuts={shortcutAria('B')}
              className="group/brand relative flex size-9 items-center justify-center rounded-[7px] transition-colors hover:bg-foreground/[0.06]"
            >
              <img
                src="/Boxs/Box 2.png"
                alt=""
                className="size-8 rounded-md object-contain transition-opacity group-hover/brand:opacity-0"
              />
              <PanelRight className="absolute size-[18px] text-muted-foreground opacity-0 transition-opacity group-hover/brand:opacity-100" />
            </button>
          </Tooltip>
        ) : (
          <div
            className={cn(
              'flex min-w-0 flex-1 items-center justify-between gap-2 ps-1.5',
              compact && 'justify-center ps-0'
            )}
          >
            <span className="group/brand flex min-w-0 items-center gap-2">
              <img
                src="/Boxs/Box 2.png"
                alt="جعبه"
                className="size-8 shrink-0 rounded-md object-contain"
              />
              <span className="max-w-0 overflow-hidden whitespace-nowrap text-[13px] font-medium text-foreground opacity-0 transition-all duration-200 group-hover/brand:max-w-12 group-hover/brand:opacity-100">
                جعبه
              </span>
            </span>

            {!compact && (
              <div className="flex shrink-0 items-center gap-1">
                <DropdownMenu open={newMenuOpen} onOpenChange={setNewMenuOpen}>
                  <DropdownMenuTrigger asChild>
                    <Tooltip content="جدید" shortcut="N" side="bottom" disabled={newMenuOpen}>
                      <button
                        type="button"
                        aria-label="جدید"
                        aria-keyshortcuts="N"
                        className="sidebar-primary-action flex size-7 shrink-0 items-center justify-center rounded-[7px] text-muted-foreground outline-none transition-colors hover:bg-foreground/[0.06] hover:text-foreground data-[state=open]:bg-foreground/[0.08] data-[state=open]:text-foreground"
                      >
                        <Plus className="size-4" />
                      </button>
                    </Tooltip>
                  </DropdownMenuTrigger>

                  <DropdownMenuContent
                    align="end"
                    sideOffset={6}
                    className="w-44 p-1"
                    style={{ zIndex: CHROME_MENU_Z }}
                  >
                    <DropdownMenuItem
                      onSelect={() => {
                        onOpenAdd();
                        onNavigate?.();
                      }}
                    >
                      <SquareCheck className="size-3.5 text-subtle" />
                      <span className="flex-1">کار</span>
                      <Shortcut>T</Shortcut>
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onSelect={() => {
                        onOpenNote();
                        onNavigate?.();
                      }}
                    >
                      <SquareText className="size-3.5 text-subtle" />
                      <span className="flex-1">یادداشت</span>
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>

                {onOpenSearch && (
                  <Tooltip content="جستجو" shortcut={shortcutLabel('P')} side="bottom">
                    <button
                      type="button"
                      onClick={() => {
                        onOpenSearch();
                        onNavigate?.();
                      }}
                      aria-label="جستجوی همه‌کاره"
                      aria-keyshortcuts={shortcutAria('P')}
                      className="flex h-7 shrink-0 items-center gap-1.5 rounded-[7px] px-2 text-muted-foreground outline-none transition-colors hover:bg-foreground/[0.06] hover:text-foreground"
                    >
                      <Search className="size-[15px] shrink-0" />
                      <Shortcut>{shortcutLabel('P')}</Shortcut>
                    </button>
                  </Tooltip>
                )}
              </div>
            )}
          </div>
        )}

        {!compact && (showNavControls || onClose) && (
          <div className="flex shrink-0 items-center gap-0.5">
            {showNavControls && (
              <>
                <Tooltip content="بازگشت" side="bottom" disabled={!canGoBack}>
                  <button
                    type="button"
                    onClick={onBack}
                    disabled={!canGoBack}
                    aria-label="بازگشت"
                    className="flex size-7 items-center justify-center rounded-[7px] text-muted-foreground transition-colors hover:bg-foreground/[0.06] hover:text-foreground disabled:pointer-events-none disabled:opacity-30"
                  >
                    <RiArrowRightSLine className="size-[18px]" />
                  </button>
                </Tooltip>
                <Tooltip content="جلو" side="bottom" disabled={!canGoForward}>
                  <button
                    type="button"
                    onClick={onForward}
                    disabled={!canGoForward}
                    aria-label="جلو"
                    className="flex size-7 items-center justify-center rounded-[7px] text-muted-foreground transition-colors hover:bg-foreground/[0.06] hover:text-foreground disabled:pointer-events-none disabled:opacity-30"
                  >
                    <RiArrowLeftSLine className="size-[18px]" />
                  </button>
                </Tooltip>
                {canCollapse && onToggleCollapsed && (
                  <Tooltip content="بستن سایدبار" shortcut={collapseShortcut} side="bottom">
                    <button
                      type="button"
                      onClick={onToggleCollapsed}
                      aria-label="بستن سایدبار"
                      aria-keyshortcuts={shortcutAria('B')}
                      className="flex size-7 items-center justify-center rounded-[7px] text-subtle transition-colors hover:bg-foreground/[0.06] hover:text-foreground"
                    >
                      <PanelRight className="size-[16px]" />
                    </button>
                  </Tooltip>
                )}
              </>
            )}
            {onClose && (
              <Tooltip content="بستن منو" side="bottom">
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="بستن منو"
                  className="flex size-7 items-center justify-center rounded-[7px] text-subtle transition-colors hover:bg-foreground/[0.06] hover:text-foreground"
                >
                  <X className="size-[17px]" />
                </button>
              </Tooltip>
            )}
          </div>
        )}
      </div>

      <nav
        className={cn(
          'mt-2 flex flex-col gap-0.5',
          compact && 'items-center'
        )}
        aria-label="صفحه‌ها"
      >
        {sidebarConfig.visibleNav.tasks &&
          NAV_ITEMS.map((item) => (
            <SidebarNavItem
              key={item.id}
              label={item.label}
              icon={item.icon}
              activeIcon={item.activeIcon}
              active={item.match.includes(activeTab)}
              compact={compact}
              onClick={() => navigate(item.id)}
            />
          ))}

        {sidebarConfig.visibleNav.upcoming && (
          <SidebarNavItem
            label="پیش‌رو"
            icon={CalendarRange}
            active={activeTab === 'upcoming'}
            compact={compact}
            onClick={() => navigate('upcoming')}
          />
        )}

        {sidebarConfig.visibleNav.habits && (
          <SidebarNavItem
            label="عادت‌ها"
            icon={Flame}
            active={activeTab === 'habits'}
            compact={compact}
            onClick={() => navigate('habits')}
          />
        )}

        {sidebarConfig.visibleNav.calendar && (
          <SidebarNavItem
            label="تقویم"
            icon={Calendar}
            active={activeTab === 'calendar'}
            compact={compact}
            onClick={() => navigate('calendar')}
          />
        )}

        {sidebarConfig.visibleNav.notes && (
          <SidebarNavItem
            label="یادداشت‌ها"
            icon={SquareText}
            active={activeTab === 'notebook' && !section && !route.folderId}
            compact={compact}
            onClick={() => {
              navigateRoute({ tab: 'notebook', folderId: null, noteId: null, section: null });
              onNavigate?.();
            }}
          />
        )}

        {sidebarConfig.visibleNav.boxes && (
          <>
            <div
              data-active={
                activeTab === 'notebook' && (section === 'boxes' || Boolean(route.folderId))
                  ? 'true'
                  : undefined
              }
              className={cn(
                'sidebar-notes-row group group/notes relative flex h-8 items-center rounded-[7px] text-[13px] transition-colors',
                activeTab === 'notebook' && (section === 'boxes' || Boolean(route.folderId))
                  ? 'bg-foreground/[0.065] text-foreground'
                  : 'text-muted-foreground hover:bg-foreground/[0.05] hover:text-foreground',
                compact ? 'w-full justify-center' : 'ps-2'
              )}
            >
              <Tooltip
                content={compact ? 'باکس‌ها' : notesOpen ? 'بستن باکس‌ها' : 'باز کردن باکس‌ها'}
                side={compact ? 'left' : 'top'}
                sideOffset={compact ? 10 : 6}
              >
                <button
                  type="button"
                  onClick={() => {
                    if (compact) {
                      navigateRoute({ tab: 'notebook', folderId: null, noteId: null, section: 'boxes' });
                      onNavigate?.();
                      return;
                    }
                    setNotesOpen((open) => !open);
                  }}
                  aria-label={
                    compact
                      ? 'باکس‌ها'
                      : notesOpen
                      ? 'بستن لیست باکس‌ها'
                      : 'باز کردن لیست باکس‌ها'
                  }
                  aria-expanded={compact ? undefined : notesOpen}
                  aria-controls={compact ? undefined : 'sidebar-notes-tree'}
                  className={cn(
                    'flex size-6 shrink-0 items-center justify-center rounded-md text-current outline-none',
                    !compact && '-ms-1'
                  )}
                >
                  {compact ? (
                    <Folder className="size-[17px] shrink-0" />
                  ) : (
                    <span className="relative flex size-[16px] items-center justify-center">
                      <Folder className="size-[16px] shrink-0 group-hover/notes:hidden group-focus-within/notes:hidden max-md:hidden" />
                      <ChevronDown
                        className={cn(
                          'hidden size-[15px] shrink-0 transition-transform duration-150 group-hover/notes:block group-focus-within/notes:block max-md:block',
                          !notesOpen && 'rotate-90'
                        )}
                      />
                    </span>
                  )}
                </button>
              </Tooltip>

              {!compact && (
                <button
                  type="button"
                  onClick={() => {
                    navigateRoute({ tab: 'notebook', folderId: null, noteId: null, section: 'boxes' });
                    onNavigate?.();
                    setNotesOpen(true);
                  }}
                  aria-current={
                    activeTab === 'notebook' && section === 'boxes' ? 'page' : undefined
                  }
                  className="flex h-full min-w-0 flex-1 items-center ps-1.5 pe-2 text-right outline-none"
                >
                  <span className="flex-1 truncate leading-5">باکس‌ها</span>
                </button>
              )}
            </div>

            {!compact && (
              <SmoothCollapse id="sidebar-notes-tree" open={notesOpen}>
                <div className="mt-0.5 ps-2">
                  <SidebarFolderTree
                    showAll={false}
                    onNavigate={() => {
                      onTabChange('notebook');
                      onNavigate?.();
                    }}
                  />
                </div>
              </SmoothCollapse>
            )}
          </>
        )}

        {sidebarConfig.visibleNav.tags && (
          <SidebarNavItem
            label="برچسب‌ها"
            icon={Hash}
            active={activeTab === 'notebook' && section === 'tags'}
            compact={compact}
            onClick={() => {
              navigateRoute({ tab: 'notebook', folderId: null, noteId: null, section: 'tags' });
              onNavigate?.();
            }}
          />
        )}

        {sidebarConfig.visibleNav.views && (
          <SidebarNavItem
            label="نماها"
            icon={Filter}
            active={activeTab === 'views'}
            compact={compact}
            onClick={() => navigate('views')}
          />
        )}

        {sidebarConfig.visibleNav.collections && (
          <SidebarNavItem
            label="مجموعه‌ها"
            icon={Table2}
            active={activeTab === 'collections'}
            compact={compact}
            onClick={() => navigate('collections')}
          />
        )}

        {sidebarConfig.visibleNav.saved && (
          <SidebarNavItem
            label="ذخیره‌شده‌ها"
            icon={Bookmark}
            active={activeTab === 'saved'}
            compact={compact}
            onClick={() => navigate('saved')}
          />
        )}
      </nav>

      {sidebarConfig.visibleNav.focus && (
        <div className={cn('mt-4 flex flex-col gap-0.5', compact && 'items-center')}>
          {TOOL_ITEMS.map((item) => (
            <SidebarNavItem
              key={item.id}
              label={item.label}
              icon={item.icon}
              active={activeTab === item.id}
              compact={compact}
              trailing={item.id === 'focus' ? <FocusSidebarBadge compact={compact} /> : undefined}
              onClick={() => navigate(item.id)}
            />
          ))}
        </div>
      )}

      {!compact && (
        <section aria-label="بخش‌های سایدبار" className="mt-5 space-y-5">
          {sidebarConfig.sections.map((sec) => {
            if (!sec.visible) return null;
            if (sec.id === 'pinned') {
              if (pinnedItems.length === 0 && pinnedTags.length === 0) return null;
              return (
                <div key="pinned" aria-labelledby="sidebar-pinned-heading">
                  <div className="recents-header flex h-7 items-center px-2">
                    <h2 id="sidebar-pinned-heading" className="min-w-0 flex-1">
                      <button
                        type="button"
                        onClick={() => setPinnedExpanded((expanded) => !expanded)}
                        aria-expanded={pinnedExpanded}
                        aria-controls="sidebar-pinned-list"
                        className="inline-flex max-w-full items-center gap-1 rounded-sm text-[11px] font-medium text-subtle transition-colors hover:text-foreground"
                      >
                        <span>پین‌شده</span>
                        <ChevronDown
                          className={cn(
                            'recents-controls size-3.5 shrink-0 transition-transform duration-150',
                            !pinnedExpanded && 'rotate-90'
                          )}
                        />
                      </button>
                    </h2>
                  </div>
                  <SmoothCollapse id="sidebar-pinned-list" open={pinnedExpanded}>
                    <div className="flex flex-col gap-0.5">
                      {pinnedTags.map((tag) => {
                        const color = getTagColor(tag);
                        return (
                          <button
                            key={`tag-${tag.id}`}
                            type="button"
                            onClick={() => {
                              navigateRoute({
                                tab: 'notebook',
                                folderId: null,
                                noteId: null,
                                section: 'tags',
                                tagId: tag.id,
                              });
                              onNavigate?.();
                            }}
                            className="group/pinned-tag flex h-8 w-full min-w-0 items-center gap-2 rounded-[7px] px-1.5 text-right transition-colors hover:bg-foreground/[0.055]"
                          >
                            <span className="flex size-5 shrink-0 items-center justify-center">
                              <Hash className={cn('size-[15px]', color.text)} />
                            </span>
                            <span className="min-w-0 flex-1 truncate text-[13px] leading-5 text-muted-foreground group-hover/pinned-tag:text-foreground">
                              {tag.name}
                            </span>
                          </button>
                        );
                      })}
                      {pinnedItems.map(renderRecentItem)}
                    </div>
                  </SmoothCollapse>
                </div>
              );
            }

            return (
              <div key="recents" aria-labelledby="sidebar-recents-heading">
                <div
                  className={cn(
                    'recents-header flex h-7 items-center gap-1 px-2',
                    recentsOpen && 'recents-header-open'
                  )}
                >
                  <h2 id="sidebar-recents-heading" className="min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={toggleRecents}
                      aria-expanded={recentsExpanded}
                      aria-controls="sidebar-recents-list"
                      className="inline-flex max-w-full items-center gap-1 rounded-sm text-[11px] font-medium text-subtle transition-colors hover:text-foreground"
                    >
                      <span>اخیر</span>
                      <ChevronDown
                        className={cn(
                          'recents-controls size-3.5 shrink-0 transition-transform duration-150',
                          !recentsExpanded && 'rotate-90'
                        )}
                      />
                    </button>
                  </h2>
                  <Tooltip content={recentsOpen ? 'بستن جستجوی اخیر' : 'جستجو در اخیر'} side="top">
                    <button
                      type="button"
                      onClick={() => {
                        setRecentsExpanded(true);
                        if (recentsOpen) closeRecentsSearch();
                        else setRecentsOpen(true);
                      }}
                      aria-label={recentsOpen ? 'بستن جستجوی اخیر' : 'جستجو در اخیر'}
                      aria-expanded={recentsOpen}
                      className={cn(
                        'recents-controls flex size-6 items-center justify-center rounded-[5px] text-subtle transition-colors hover:bg-foreground/[0.06] hover:text-foreground',
                        recentsOpen && 'bg-foreground/[0.07] text-foreground'
                      )}
                    >
                      <Search className="size-3.5" />
                    </button>
                  </Tooltip>

                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Tooltip
                        content={`مرتب‌سازی اخیر · ${RECENT_SORTS.find((option) => option.id === recentsSort)?.label}`}
                        side="top"
                      >
                        <button
                          type="button"
                          aria-label="مرتب‌سازی اخیر"
                          className={cn(
                            'recents-controls flex size-6 items-center justify-center rounded-[5px] text-subtle transition-colors hover:bg-foreground/[0.06] hover:text-foreground',
                            recentsSort !== 'recent' && 'text-foreground'
                          )}
                        >
                          <ArrowUpDown className="size-3.5" />
                        </button>
                      </Tooltip>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent
                      align="end"
                      sideOffset={6}
                      className="w-40 p-1"
                      style={{ zIndex: CHROME_MENU_Z }}
                    >
                      {RECENT_SORTS.map((option) => (
                        <DropdownMenuItem
                          key={option.id}
                          onSelect={() => setRecentsSort(option.id)}
                        >
                          <span className="flex-1">{option.label}</span>
                          {recentsSort === option.id && <Check className="size-3.5" />}
                        </DropdownMenuItem>
                      ))}
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>

                <SmoothCollapse id="sidebar-recents-list" open={recentsExpanded}>
                  <SmoothCollapse open={recentsOpen}>
                    <div className="px-1 pb-1.5 pt-0.5">
                      <div className="flex h-8 items-center gap-1.5 rounded-[7px] border border-border/60 bg-foreground/[0.04] px-2">
                        <Search className="size-3.5 shrink-0 text-subtle" />
                        <input
                          value={recentsQuery}
                          onChange={(event) => setRecentsQuery(event.target.value)}
                          onKeyDown={(event) => {
                            if (event.key === 'Escape') closeRecentsSearch();
                          }}
                          placeholder="جستجو در اخیر"
                          aria-label="جستجو در موارد اخیر"
                          className="min-w-0 flex-1 bg-transparent text-[12px] text-foreground outline-none placeholder:text-subtle"
                        />
                        {recentsQuery && (
                          <button
                            type="button"
                            onClick={() => setRecentsQuery('')}
                            aria-label="پاک کردن جستجو"
                            className="flex size-5 items-center justify-center rounded text-subtle hover:text-foreground"
                          >
                            <X className="size-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  </SmoothCollapse>

                  {recentsLoading ? (
                    <div className="h-0" aria-hidden="true" />
                  ) : visibleRecents.length === 0 ? (
                    <p className="px-2 py-1 text-[12px] leading-5 text-subtle">
                      {recentsQuery ? 'نتیجه‌ای پیدا نشد.' : 'هنوز چیزی برای نمایش نیست.'}
                    </p>
                  ) : (
                    <div className="flex flex-col gap-0.5">{visibleRecents.map(renderRecentItem)}</div>
                  )}
                </SmoothCollapse>
              </div>
            );
          })}
        </section>
      )}

      </div>

      <div className={cn('mt-auto flex shrink-0 flex-col pt-3', compact && 'items-center')}>
        {compact && onOpenSearch && (
          <Tooltip content="جستجو" shortcut={shortcutLabel('P')} side="left" sideOffset={10}>
            <button
              type="button"
              onClick={() => {
                onOpenSearch();
                onNavigate?.();
              }}
              aria-label="جستجوی همه‌کاره"
              aria-keyshortcuts={shortcutAria('P')}
              className="group relative flex size-9 items-center justify-center rounded-[7px] text-muted-foreground transition-colors hover:bg-foreground/[0.055] hover:text-foreground"
            >
              <Search className="size-[17px]" />
            </button>
          </Tooltip>
        )}
        {/* The phone drawer gets its own settings row: a menu inside the account
            menu is two taps too deep for a full page of options. */}
        <button
          type="button"
          onClick={() => {
            onOpenSettings('main');
            onNavigate?.();
          }}
          aria-label="تنظیمات"
          className="mb-1 flex h-10 w-full items-center gap-2.5 rounded-[7px] px-2 text-right text-[13px] font-medium text-muted-foreground transition-colors hover:bg-foreground/[0.055] hover:text-foreground md:hidden"
        >
          <Settings className="size-4 shrink-0 opacity-80" />
          <span className="flex-1">تنظیمات</span>
        </button>
        <AccountMenu
          compact={compact}
          onOpenSettings={onOpenSettings}
          onOpenAuth={onOpenAuth}
          onOpenTags={() => {
            navigateRoute({ tab: 'notebook', folderId: null, noteId: null, section: 'tags' });
            onNavigate?.();
          }}
        />
      </div>
    </aside>
  );
};

const SidebarNavItem: React.FC<{
  label: string;
  icon: LucideIcon;
  activeIcon?: LucideIcon;
  active?: boolean;
  compact?: boolean;
  trailing?: React.ReactNode;
  onClick: () => void;
}> = ({ label, icon, activeIcon, active = false, compact = false, trailing, onClick }) => {
  const Glyph = active && activeIcon ? activeIcon : icon;

  return (
    <Tooltip content={label} side="left" sideOffset={10} disabled={!compact}>
      <button
        type="button"
        onClick={onClick}
        aria-current={active ? 'page' : undefined}
        aria-label={compact ? label : undefined}
        className={cn(
          'group relative flex h-8 w-full items-center rounded-[7px] text-[13px] font-medium transition-colors',
          compact ? 'justify-center' : 'gap-2 px-2',
          active
            ? 'bg-foreground/[0.065] text-foreground'
            : 'text-muted-foreground hover:bg-foreground/[0.05] hover:text-foreground'
        )}
      >
        <Glyph className="size-[16px] shrink-0" />
        {!compact && <span className="min-w-0 flex-1 truncate text-right leading-5">{label}</span>}
        {trailing &&
          (compact ? (
            <span className="absolute -top-1 -end-1">{trailing}</span>
          ) : (
            <span className="shrink-0">{trailing}</span>
          ))}
      </button>
    </Tooltip>
  );
};

