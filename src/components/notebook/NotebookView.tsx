import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { Box, Note, Task } from '@/types/models';
import { useNotebook } from './NotebookContext';
import { NoteCard } from './NoteCard';
import { NotesMasonry } from './NotesMasonry';
import { FolderTile } from './FolderTile';
import { MoveNoteModal } from './MoveNoteModal';
import { CreateBoxSheet } from '@/components/boxes/CreateBoxSheet';
import { BoxThumbnail } from '@/components/boxes/BoxThumbnail';
import { BoxWorkspaceView } from '@/components/boxes/BoxWorkspaceView';
import { ProjectHeader } from '@/components/project/ProjectHeader';
import { ProjectTasks } from '@/components/project/ProjectTasks';
import { ProjectBoard } from '@/components/project/ProjectBoard';
import { TaskEditModal } from '@/components/task/LazyTaskEditModal';
import { DATA_CHANGED_EVENT } from '@/lib/ai/refresh';
import { DeleteConfirmSheet } from '@/components/common/DeleteConfirmSheet';
import { boxRepo, taskRepo } from '@/repositories';
import { toast } from '@/lib/toast';
import { toPersianDigits } from '@/lib/jalali';
import { stripMarkdownForPreview } from '@/lib/markdown';
import { formatNoteDate, getNoteColorPreset, NOTE_COLOR_PRESETS } from './noteTheme';
import { NOTE_ICON_BY_ID } from './noteIconData';
import { Tooltip } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';
import { useRoute } from '@/lib/router';
import { getTagColor } from '@/components/tags/tagTheme';
import { Segmented } from '@/components/ui/segmented';
import { Chip } from '@/components/ui/chip';
import {
  RiAddLine,
  RiArrowDownSLine,
  RiCheckLine,
  RiDeleteBinLine,
  RiEditLine,
  RiFolderAddLine,
  RiHashtag,
  RiLayoutGridLine,
  RiListCheck,
  RiMoreLine,
  RiPaletteLine,
  RiFolderOpenLine,
  RiFolderTransferLine,
  RiFileCopyLine,
  RiFileTextLine,
  RiPushpinLine,
  RiPushpinFill,
  RiSortAsc,
  RiStarLine,
  RiSunLine,
  RiTimeLine,
} from '@remixicon/react';
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuSub,
  ContextMenuSubContent,
  ContextMenuSubTrigger,
  ContextMenuTrigger,
} from '@/components/ui/context-menu';
import {
  createNoteTemplate,
  deleteNoteTemplate,
  duplicateNoteTemplate,
  folderUsage,
  JOURNAL_TEMPLATE_ID,
  loadNoteTemplates,
  setTemplateUsage,
  templateFolderId,
  templateUsageKind,
  type NoteTemplate,
} from '@/lib/noteTemplates';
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
  noteMenuContentClass,
  noteMenuDangerClass,
  noteMenuItemClass,
  noteMenuSeparatorClass,
} from './noteMenu';

interface TrailItem {
  id: string | null | 'all_notes';
  title: string;
}

type NoteSort = 'newest' | 'oldest' | 'updated' | 'title';
type FolderSort = 'newest' | 'title' | 'count';
type NoteGroup = 'none' | 'folder' | 'date';
type NoteViewMode = 'grid' | 'list';
type ExplorerNoteTab = 'recent' | 'all' | 'pinned' | 'unfiled';

const NOTE_SORT_OPTIONS: { value: NoteSort; label: string }[] = [
  { value: 'newest', label: 'تازه‌ترین' },
  { value: 'oldest', label: 'قدیمی‌ترین' },
  { value: 'updated', label: 'آخرین ویرایش' },
  { value: 'title', label: 'عنوان (الفبا)' },
];

const FOLDER_SORT_OPTIONS: { value: FolderSort; label: string }[] = [
  { value: 'newest', label: 'تازه‌ترین' },
  { value: 'title', label: 'عنوان (الفبا)' },
  { value: 'count', label: 'بیشترین یادداشت' },
];

const NOTE_GROUP_OPTIONS: { value: NoteGroup; label: string }[] = [
  { value: 'none', label: 'بدون گروه‌بندی' },
  { value: 'folder', label: 'پوشه' },
  { value: 'date', label: 'تاریخ ویرایش' },
];

const readStored = <T extends string>(key: string, allowed: readonly T[], fallback: T): T => {
  try {
    const value = window.localStorage.getItem(key) as T | null;
    return value && allowed.includes(value) ? value : fallback;
  } catch {
    return fallback;
  }
};

const ancestorTrail = (box: Box | null, boxesMap: Record<string, Box>): Box[] => {
  const chain: Box[] = [];
  const seen = new Set<string>();
  let cursor = box?.parent_id ? boxesMap[box.parent_id] : null;
  while (cursor && !seen.has(cursor.id)) {
    seen.add(cursor.id);
    chain.unshift(cursor);
    cursor = cursor.parent_id ? boxesMap[cursor.parent_id] : null;
  }
  return chain;
};

/** The last tile in every notes grid: one tap starts a note. */
const NewNoteCard: React.FC<{ onClick: () => void }> = ({ onClick }) => (
  <button
    type="button"
    onClick={onClick}
    title="یادداشت جدید"
    className="group flex min-h-[188px] w-full flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-border/70 px-2 py-4 text-center outline-none transition-colors hover:border-border hover:bg-secondary/40 focus-visible:ring-2 focus-visible:ring-ring"
  >
    <span className="flex size-10 shrink-0 items-center justify-center rounded-full border border-border/60 text-muted-foreground transition-colors group-hover:border-foreground/30 group-hover:text-foreground">
      <RiAddLine className="size-5" />
    </span>
    <span className="block w-full truncate text-[12.5px] font-medium leading-5 text-foreground">
      یادداشت جدید
    </span>
  </button>
);

export const NotebookView: React.FC = () => {
  const { route } = useRoute();
  const {
    notes,
    boxes,
    tagsMap,
    currentFolderId,
    setCurrentFolderId,
    boxNotesCountMap,
    editingNote,
    setEditingNote,
    noteEditModalOpen,
    setNoteEditModalOpen,
    openNoteInPeek,
    openNoteInPage,
    createBoxOpen,
    setCreateBoxOpen,
    boxToEdit,
    setBoxToEdit,
    targetParentBoxId,
    setTargetParentBoxId,
    loadData,
    handleCreateNewNote,
    setEditingTemplate,
    setTemplateEditorOpen,
    handleOpenCreateBox,
    handleDropOnBox,
  } = useNotebook();

  const [dragOverBoxId, setDragOverBoxId] = useState<string | null | 'root'>(null);
  const [moveNoteModalOpen, setMoveNoteModalOpen] = useState(false);
  const [noteToMove, setNoteToMove] = useState<Note | null>(null);
  const [boxToDelete, setBoxToDelete] = useState<Box | null>(null);
  const [templatesMenuOpen, setTemplatesMenuOpen] = useState(false);
  const [templates, setTemplates] = useState<NoteTemplate[]>([]);
  const [inlineFolderOpen, setInlineFolderOpen] = useState(false);
  const [inlineFolderName, setInlineFolderName] = useState('');
  const [inlineFolderBusy, setInlineFolderBusy] = useState(false);
  const inlineFolderInputRef = useRef<HTMLInputElement | null>(null);
  const [headerSlot, setHeaderSlot] = useState<HTMLElement | null>(null);

  useEffect(() => {
    const syncSlot = () => setHeaderSlot(document.getElementById('app-header-slot'));
    syncSlot();
    window.addEventListener('resize', syncSlot);
    return () => window.removeEventListener('resize', syncSlot);
  }, []);

  useEffect(() => {
    setInlineFolderOpen(false);
    setInlineFolderName('');
  }, [currentFolderId]);

  const startInlineFolder = () => {
    setInlineFolderOpen(true);
    setInlineFolderName('');
    window.setTimeout(() => inlineFolderInputRef.current?.focus(), 20);
  };

  const submitInlineFolder = async () => {
    const title = inlineFolderName.trim();
    if (!title) {
      setInlineFolderOpen(false);
      return;
    }
    if (inlineFolderBusy) return;
    setInlineFolderBusy(true);
    try {
      await boxRepo.create({
        parent_id: currentBox?.id ?? null,
        title,
        image: 'Box 1.png',
      });
      setInlineFolderOpen(false);
      setInlineFolderName('');
      await loadData();
    } catch (err) {
      console.error('Failed to create folder:', err);
      toast.error('ساخت پوشه انجام نشد');
    } finally {
      setInlineFolderBusy(false);
    }
  };

  // A project page keeps the notes experience and adds two tabs of its own.
  const [projectTab, setProjectTab] = useState<'notes' | 'tasks' | 'board'>('notes');
  const [projectTasks, setProjectTasks] = useState<Task[]>([]);
  const [projectTaskToEdit, setProjectTaskToEdit] = useState<Task | null>(null);

  const [noteSort, setNoteSort] = useState<NoteSort>(() =>
    readStored('notebook.noteSort', ['newest', 'oldest', 'updated', 'title'], 'newest')
  );

  const [folderSort, setFolderSort] = useState<FolderSort>(() =>
    readStored('notebook.folderSort', ['newest', 'title', 'count'], 'newest')
  );

  const [noteGroup, setNoteGroup] = useState<NoteGroup>(() =>
    readStored('notebook.noteGroup', ['none', 'folder', 'date'], 'none')
  );

  const [viewMode, setViewMode] = useState<NoteViewMode>(() =>
    readStored('notebook.viewMode', ['grid', 'list'], 'grid')
  );

  const [foldersExpanded, setFoldersExpanded] = useState(true);
  const [notesExpanded, setNotesExpanded] = useState(true);
  const [selectedTagId, setSelectedTagId] = useState<string | null>(null);
  const [explorerTab, setExplorerTab] = useState<ExplorerNoteTab>(() =>
    readStored('notebook.explorerTab', ['recent', 'all', 'pinned', 'unfiled'], 'all')
  );

  const changeExplorerTab = (tab: ExplorerNoteTab) => {
    setExplorerTab(tab);
    setNotesExpanded(true);
    try {
      window.localStorage.setItem('notebook.explorerTab', tab);
    } catch {
      // storage unavailable
    }
  };

  const changeViewMode = (value: NoteViewMode) => {
    setViewMode(value);
    try {
      window.localStorage.setItem('notebook.viewMode', value);
    } catch {
      // storage unavailable
    }
  };

  const changeNoteSort = (value: NoteSort) => {
    setNoteSort(value);
    try {
      window.localStorage.setItem('notebook.noteSort', value);
    } catch {
      // storage unavailable: sorting still works for this session
    }
  };

  const changeFolderSort = (value: FolderSort) => {
    setFolderSort(value);
    try {
      window.localStorage.setItem('notebook.folderSort', value);
    } catch {
      // storage unavailable: sorting still works for this session
    }
  };

  const changeNoteGroup = (value: NoteGroup) => {
    setNoteGroup(value);
    try {
      window.localStorage.setItem('notebook.noteGroup', value);
    } catch {
      // storage unavailable: grouping still works for this session
    }
  };

  const boxesMap = useMemo(() => {
    const map: Record<string, Box> = {};
    boxes.forEach((b) => (map[b.id] = b));
    return map;
  }, [boxes]);

  const rootBoxes = useMemo(() => boxes.filter((b) => !b.parent_id), [boxes]);

  const currentBox = useMemo(() => {
    if (!currentFolderId || currentFolderId === 'all_notes') return null;
    return boxesMap[currentFolderId] || null;
  }, [currentFolderId, boxesMap]);

  const currentSubBoxes = useMemo(() => {
    if (!currentFolderId || currentFolderId === 'all_notes') return [];
    return boxes.filter((b) => b.parent_id === currentFolderId);
  }, [boxes, currentFolderId]);

  const folderBoxes = currentFolderId === null ? rootBoxes : currentSubBoxes;

  const isProject = Boolean(currentBox?.kind && currentBox.kind !== 'folder');
  const isBoxesView = route.section === 'boxes' || Boolean(currentBox);
  /** An open box draws its own title and actions, so the page header steps aside. */
  const isInsideBox = Boolean(currentBox);

  /** Tags actually used by notes, ordered by frequency, for the flat Notes filter bar. */
  const availableNoteTags = useMemo(() => {
    const counts = new Map<string, number>();
    notes.forEach((n) => {
      (n.tag_ids || []).forEach((id) => {
        if (tagsMap[id]) counts.set(id, (counts.get(id) || 0) + 1);
      });
    });
    return [...counts.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([id, count]) => ({ tag: tagsMap[id], count }));
  }, [notes, tagsMap]);

  const reloadProjectTasks = useCallback(async () => {
    try {
      setProjectTasks(await taskRepo.list());
    } catch (error) {
      console.error('Failed to load the project tasks:', error);
    }
  }, []);

  const reloadProject = useCallback(async () => {
    await Promise.all([loadData(), reloadProjectTasks()]);
  }, [loadData, reloadProjectTasks]);

  useEffect(() => {
    setProjectTab('notes');
  }, [currentBox?.id]);

  // Any other screen can tick a task of this project; the page follows along.
  useEffect(() => {
    if (!isProject) {
      setProjectTasks([]);
      return;
    }
    void reloadProjectTasks();
    const refresh = () => void reloadProject();
    window.addEventListener('task-updated', refresh);
    window.addEventListener(DATA_CHANGED_EVENT, refresh);
    return () => {
      window.removeEventListener('task-updated', refresh);
      window.removeEventListener(DATA_CHANGED_EVENT, refresh);
    };
  }, [isProject, currentBox?.id, reloadProject, reloadProjectTasks]);

  // A folder can disappear (deleted here or in another window); never stay in it.
  useEffect(() => {
    if (
      typeof currentFolderId === 'string' &&
      currentFolderId !== 'all_notes' &&
      !boxesMap[currentFolderId]
    ) {
      setCurrentFolderId(null);
    }
  }, [currentFolderId, boxesMap, setCurrentFolderId]);

  const trail = useMemo<TrailItem[]>(() => {
    if (currentFolderId === 'all_notes') {
      return [
        { id: null, title: 'یادداشت‌ها' },
        { id: 'all_notes', title: 'همه یادداشت‌ها' },
      ];
    }
    if (currentBox) {
      return [
        { id: null, title: 'باکس‌ها' },
        ...ancestorTrail(currentBox, boxesMap).map((b) => ({ id: b.id, title: b.title })),
        { id: currentBox.id, title: currentBox.title },
      ];
    }
    if (route.section === 'boxes') {
      return [{ id: null, title: 'باکس‌ها' }];
    }
    return [{ id: null, title: 'یادداشت‌ها' }];
  }, [currentFolderId, currentBox, boxesMap, route.section]);

  /** The page title and its ancestor path, mirroring the Today view header. */
  const currentTitle = trail[trail.length - 1].title;

  /**
   * Item count per folder: the notes directly inside it plus its subfolders,
   * so a folder that only holds other folders never reads as empty.
   */
  const boxItemCountMap = useMemo(() => {
    const childCount: Record<string, number> = {};
    boxes.forEach((b) => {
      if (b.parent_id) childCount[b.parent_id] = (childCount[b.parent_id] || 0) + 1;
    });
    const map: Record<string, number> = {};
    boxes.forEach((b) => {
      map[b.id] = (boxNotesCountMap[b.id] || 0) + (childCount[b.id] || 0);
    });
    return map;
  }, [boxes, boxNotesCountMap]);

  const sortedFolderBoxes = useMemo(() => {
    const list = [...folderBoxes];
    if (folderSort === 'title') {
      list.sort((a, b) => (a.title || '').localeCompare(b.title || '', 'fa'));
    } else if (folderSort === 'count') {
      list.sort(
        (a, b) => (boxItemCountMap[b.id] || 0) - (boxItemCountMap[a.id] || 0)
      );
    } else {
      list.sort(
        (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
      );
    }
    return list;
  }, [folderBoxes, folderSort, boxItemCountMap]);

  const displayedNotes = useMemo(() => {
    let base: Note[] = [];
    if (!isBoxesView) {
      base = [...notes];
      if (selectedTagId) {
        base = base.filter((n) => (n.tag_ids || []).includes(selectedTagId));
      }
      if (explorerTab === 'pinned') {
        base = base.filter((n) => Boolean(n.pinned));
      } else if (explorerTab === 'unfiled') {
        base = base.filter((n) => !(n.tag_ids && n.tag_ids.length > 0));
      }
    } else if (currentFolderId === 'all_notes') {
      base = [...notes];
    } else if (currentFolderId === null) {
      if (explorerTab === 'unfiled') {
        base = notes.filter((n) => !n.box_id);
      } else if (explorerTab === 'pinned') {
        base = notes.filter((n) => Boolean(n.pinned));
      } else {
        base = [...notes];
      }
    } else {
      base = notes.filter((n) => n.box_id === currentFolderId);
      if (explorerTab === 'pinned') {
        base = base.filter((n) => Boolean(n.pinned));
      }
    }

    const time = (iso?: string) => (iso ? new Date(iso).getTime() : 0);

    if (explorerTab === 'recent' && currentFolderId !== 'all_notes' && !selectedTagId) {
      return [...base]
        .sort(
          (a, b) =>
            time(b.updated_at || b.created_at) - time(a.updated_at || a.created_at)
        )
        .slice(0, 12);
    }

    base.sort((a, b) => {
      if (a.pinned && !b.pinned) return -1;
      if (!a.pinned && b.pinned) return 1;

      switch (noteSort) {
        case 'oldest':
          return time(a.created_at) - time(b.created_at);
        case 'updated':
          return time(b.updated_at) - time(a.updated_at);
        case 'title':
          return (a.title || '').localeCompare(b.title || '', 'fa');
        default:
          return time(b.created_at) - time(a.created_at);
      }
    });
    return base;
  }, [notes, currentFolderId, explorerTab, noteSort, isBoxesView, selectedTagId]);

  /** The same notes, split into explorer-like groups in the chosen order. */
  const groupedNotes = useMemo(() => {
    if (noteGroup === 'none') {
      return [{ key: 'all', title: '', notes: displayedNotes }];
    }

    if (noteGroup === 'folder') {
      const groups = new Map<string, Note[]>();
      displayedNotes.forEach((note) => {
        const key = note.box_id || 'root';
        const list = groups.get(key) ?? [];
        list.push(note);
        groups.set(key, list);
      });
      return [...groups.entries()].map(([key, notes]) => ({
        key,
        title: key === 'root' ? 'بدون پوشه' : boxesMap[key]?.title || 'پوشه حذف‌شده',
        notes,
      }));
    }

    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const day = 24 * 60 * 60 * 1000;
    const ageInDays = (iso?: string) => {
      if (!iso) return Number.POSITIVE_INFINITY;
      const then = new Date(iso).getTime();
      if (Number.isNaN(then)) return Number.POSITIVE_INFINITY;
      const startOfThen = new Date(then);
      startOfThen.setHours(0, 0, 0, 0);
      return Math.floor((startOfToday - startOfThen.getTime()) / day);
    };

    const buckets: { key: string; title: string; matches: (age: number) => boolean }[] = [
      { key: 'today', title: 'امروز', matches: (age) => age <= 0 },
      { key: 'yesterday', title: 'دیروز', matches: (age) => age === 1 },
      { key: 'week', title: 'این هفته', matches: (age) => age > 1 && age < 7 },
      { key: 'month', title: 'این ماه', matches: (age) => age >= 7 && age < 30 },
      { key: 'older', title: 'قدیمی‌تر', matches: (age) => age >= 30 },
    ];

    return buckets
      .map((bucket) => ({
        key: bucket.key,
        title: bucket.title,
        notes: displayedNotes.filter((note) => bucket.matches(ageInDays(note.updated_at))),
      }))
      .filter((group) => group.notes.length > 0);
  }, [displayedNotes, noteGroup, boxesMap]);

  const folderCountLabel = (id: string) => {
    const count = boxItemCountMap[id] || 0;
    return count > 0 ? toPersianDigits(count) : '';
  };

  const isDescendantOrSelf = (folderId: string, candidateParentId: string | null): boolean => {
    if (!candidateParentId) return false;
    let cursor: string | null | undefined = candidateParentId;
    const seen = new Set<string>();
    while (cursor && !seen.has(cursor)) {
      if (cursor === folderId) return true;
      seen.add(cursor);
      cursor = boxesMap[cursor]?.parent_id ?? null;
    }
    return false;
  };

  const handleDropItemOnBox = async (e: React.DragEvent, targetBoxId: string | null) => {
    e.preventDefault();
    setDragOverBoxId(null);

    const folderId = e.dataTransfer.getData('text/folder-id');
    if (folderId) {
      if (isDescendantOrSelf(folderId, targetBoxId)) return;
      const folder = boxesMap[folderId];
      if (!folder || (folder.parent_id ?? null) === targetBoxId) return;
      try {
        await boxRepo.update(folderId, { parent_id: targetBoxId });
        const targetTitle = targetBoxId ? boxesMap[targetBoxId]?.title || 'پوشه' : 'ریشه';
        toast.show(`«${folder.title}» به «${targetTitle}» منتقل شد`);
        await loadData();
      } catch (err) {
        console.error('Failed to move folder:', err);
        toast.error('جابه‌جایی پوشه انجام نشد');
      }
      return;
    }

    const noteId =
      e.dataTransfer.getData('text/note-id') || e.dataTransfer.getData('text/plain');
    if (noteId) await handleDropOnBox(noteId, targetBoxId);
  };

  // Note actions
  const handleTogglePin = async (note: Note) => {
    const { noteRepo } = await import('@/repositories');
    await noteRepo.update(note.id, { pinned: !note.pinned });
    loadData();
  };

  const handleDuplicateNote = async (note: Note) => {
    const { noteRepo } = await import('@/repositories');
    await noteRepo.duplicate(note.id);
    loadData();
  };

  const handleDeleteNote = async (note: Note) => {
    const { noteRepo } = await import('@/repositories');
    await noteRepo.softDelete(note.id);
    loadData();
  };

  const handleChangeNoteColor = async (note: Note, colorId: string) => {
    const { noteRepo } = await import('@/repositories');
    await noteRepo.update(note.id, { color: colorId });
    loadData();
  };

  /** A template fills the body; the note lands in the folder being viewed. */
  const handleCreateFromTemplate = async (template: NoteTemplate) => {
    const { noteRepo } = await import('@/repositories');
    const targetBoxId =
      currentFolderId && currentFolderId !== 'all_notes' ? currentFolderId : null;
    const created = await noteRepo.create({
      entry_id: null,
      box_id: targetBoxId,
      type: 'note',
      title: template.name,
      body: template.body,
      tag_ids: [],
      ...(template.icon ? { icon: template.icon } : {}),
      ...(template.cover ? { cover: template.cover } : {}),
      ...(template.cover && !template.cover.startsWith('data:')
        ? { color: template.cover }
        : {}),
    });
    await loadData();
    setEditingNote(created);
    setNoteEditModalOpen(true);
  };

  const refreshTemplates = async () => {
    try {
      setTemplates(await loadNoteTemplates());
    } catch (err) {
      console.error('Failed to load note templates:', err);
    }
  };

  // The chevron menu reads the stored templates each time it opens, so edits
  // made in the template editor show up here without a reload.
  useEffect(() => {
    if (templatesMenuOpen) void refreshTemplates();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [templatesMenuOpen]);

  const openTemplateEditor = (template: NoteTemplate) => {
    setTemplatesMenuOpen(false);
    setEditingTemplate(template);
    setTemplateEditorOpen(true);
  };

  const handleCreateFromTemplateClick = async (template: NoteTemplate) => {
    setTemplatesMenuOpen(false);
    await handleCreateFromTemplate(template);
  };

  const handleNewTemplate = async () => {
    try {
      const draft = await createNoteTemplate();
      await refreshTemplates();
      openTemplateEditor(draft);
    } catch (err) {
      console.error('Failed to create a template:', err);
      toast.error('ساخت تمپلیت انجام نشد');
    }
  };

  const handleDuplicateTemplate = async (template: NoteTemplate) => {
    try {
      await duplicateNoteTemplate(template.id);
      await refreshTemplates();
      toast.show('یک نسخهٔ کپی ساخته شد');
    } catch (err) {
      console.error('Failed to duplicate a template:', err);
      toast.error('تکثیر تمپلیت انجام نشد');
    }
  };

  const handleDeleteTemplate = async (template: NoteTemplate) => {
    try {
      await deleteNoteTemplate(template.id);
      await refreshTemplates();
      toast.show('تمپلیت حذف شد');
    } catch (err) {
      console.error('Failed to delete a template:', err);
      toast.error('حذف تمپلیت انجام نشد');
    }
  };

  const handleTemplateUsage = async (template: NoteTemplate, usage: string) => {
    try {
      await setTemplateUsage(template.id, usage || null);
      await refreshTemplates();
      toast.show(usage ? 'محل استفادهٔ تمپلیت ذخیره شد' : 'پیش‌فرض تمپلیت برداشته شد');
    } catch (err) {
      console.error('Failed to set the template usage:', err);
      toast.error('ذخیرهٔ محل استفاده انجام نشد');
    }
  };

  /** The small caption on a template row: where it is the default. */
  const templateUsageCaption = (template: NoteTemplate) => {
    const kind = templateUsageKind(template);
    if (kind === 'journal') return 'روزنوشت';
    if (kind === 'new-note') return 'یادداشت جدید';
    if (kind === 'folder') {
      const folderId = templateFolderId(template);
      return (folderId && boxesMap[folderId]?.title) || 'پوشه';
    }
    return '';
  };

  /** A folder takes its subfolders with it; notes and tasks inside stay safe. */
  const collectSubtreeIds = (rootId: string): string[] => {
    const ids = [rootId];
    for (let i = 0; i < ids.length; i++) {
      boxes.filter((b) => b.parent_id === ids[i]).forEach((b) => ids.push(b.id));
    }
    return ids;
  };

  const handleConfirmDeleteBox = async () => {
    if (!boxToDelete) return;
    const removedIds = collectSubtreeIds(boxToDelete.id);
    try {
      for (const id of removedIds) {
        await boxRepo.delete(id);
      }
      if (currentFolderId && removedIds.includes(currentFolderId)) {
        setCurrentFolderId(boxToDelete.parent_id ?? null);
      }
      toast.show('پوشه حذف شد، یادداشت‌هایش به ریشه منتقل شدند');
      loadData();
    } catch (err) {
      console.error('Failed to delete folder:', err);
      toast.error('خطا در حذف پوشه');
    }
  };

  const renderNoteItem = (note: Note, index: number) => {
    const noteBox = note.box_id ? boxesMap[note.box_id] : null;
    const title = note.title?.trim() || 'بدون عنوان';
    const rawBody = note.body?.trim() || note.description?.trim() || '';
    const cleanPreview = stripMarkdownForPreview(
      rawBody.startsWith(title) ? rawBody.slice(title.length).trim() : rawBody
    );
    const NoteIcon = note.icon ? NOTE_ICON_BY_ID[note.icon]?.Icon || null : null;
    const hasCustomColor = Boolean(note.color && note.color !== 'default');
    const preset = hasCustomColor ? getNoteColorPreset(note.color, index) : null;

    return (
      <ContextMenu key={note.id}>
        <ContextMenuTrigger asChild>
          <div
            className="min-w-0"
            onContextMenu={(e) => e.stopPropagation()}
          >
            {viewMode === 'list' ? (
              <div
                role="button"
                tabIndex={0}
                draggable
                onDragStart={(e) => {
                  e.dataTransfer.setData('text/plain', note.id);
                  e.dataTransfer.setData('text/note-id', note.id);
                  e.dataTransfer.effectAllowed = 'move';
                }}
                onClick={() => openNoteInPeek(note)}
                onKeyDown={(e) => {
                  if (e.target !== e.currentTarget) return;
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    openNoteInPeek(note);
                  }
                }}
                className={cn(
                  'note-list-row group/noterow flex w-full cursor-pointer items-center gap-3 rounded-[14px] border px-3.5 py-2.5 text-right outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring',
                  editingNote?.id === note.id && noteEditModalOpen
                    ? 'border-foreground/35 bg-secondary/55'
                    : 'border-border/50 bg-card hover:border-border hover:bg-secondary/45'
                )}
              >
                <span className="flex size-8 shrink-0 items-center justify-center rounded-[9px] bg-secondary/55 text-muted-foreground">
                  {NoteIcon ? (
                    <NoteIcon className="size-4" />
                  ) : (
                    <span
                      className="size-2 rounded-full"
                      style={{
                        backgroundColor: preset?.dot || 'hsl(var(--muted-foreground) / 0.55)',
                      }}
                    />
                  )}
                </span>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    {note.pinned && (
                      <RiPushpinFill className="size-3 shrink-0 text-primary" />
                    )}
                    <p className="truncate text-[13px] font-medium text-foreground">{title}</p>
                  </div>
                  {cleanPreview && (
                    <p className="mt-0.5 truncate text-[11.5px] text-muted-foreground">
                      {cleanPreview}
                    </p>
                  )}
                </div>

                {!currentBox && noteBox && (
                  <span className="hidden shrink-0 items-center gap-1 rounded-full bg-secondary/60 px-2 py-0.5 text-[10.5px] text-muted-foreground sm:inline-flex">
                    <BoxThumbnail box={noteBox} size="xs" />
                    <span className="max-w-[90px] truncate">{noteBox.title}</span>
                  </span>
                )}

                <span className="shrink-0 text-[11px] tabular-nums text-subtle">
                  {formatNoteDate(note.updated_at || note.created_at)}
                </span>
              </div>
            ) : (
              <NoteCard
                note={note}
                index={index}
                box={noteBox}
                showBoxPath={!currentBox}
                selected={editingNote?.id === note.id && noteEditModalOpen}
                tagsMap={tagsMap}
                onClick={() => openNoteInPeek(note)}
                onEdit={() => openNoteInPage(note)}
                onDelete={() => handleDeleteNote(note)}
                onDuplicate={() => handleDuplicateNote(note)}
                onTogglePin={() => handleTogglePin(note)}
                onMoveToBox={() => {
                  setNoteToMove(note);
                  setMoveNoteModalOpen(true);
                }}
                onChangeColor={(colorId) => handleChangeNoteColor(note, colorId)}
              />
            )}
          </div>
        </ContextMenuTrigger>

        <ContextMenuContent className="w-52">
          <ContextMenuItem
            className={noteMenuItemClass}
            onClick={() => openNoteInPeek(note)}
          >
            <RiEditLine className="size-3.5 text-muted-foreground" />
            <span>باز کردن در پنل کناری</span>
          </ContextMenuItem>
          <ContextMenuItem
            className={noteMenuItemClass}
            onClick={() => openNoteInPage(note)}
          >
            <RiFileTextLine className="size-3.5 text-muted-foreground" />
            <span>باز کردن تمام‌صفحه</span>
          </ContextMenuItem>

          <ContextMenuItem className={noteMenuItemClass} onClick={() => handleTogglePin(note)}>
            {note.pinned ? (
              <RiPushpinFill className="size-3.5 text-muted-foreground" />
            ) : (
              <RiPushpinLine className="size-3.5 text-muted-foreground" />
            )}
            <span>{note.pinned ? 'برداشتن سنجاق' : 'سنجاق کردن'}</span>
          </ContextMenuItem>

          <ContextMenuSub>
            <ContextMenuSubTrigger className={noteMenuItemClass}>
              <RiPaletteLine className="size-3.5 text-muted-foreground" />
              <span>رنگ کارت</span>
            </ContextMenuSubTrigger>
            <ContextMenuSubContent className="w-44">
              {NOTE_COLOR_PRESETS.map((preset) => (
                <ContextMenuItem
                  key={preset.id}
                  className={noteMenuItemClass}
                  onClick={() => handleChangeNoteColor(note, preset.id)}
                >
                  <span
                    className="size-3 shrink-0 rounded-full"
                    style={{ backgroundColor: preset.dot }}
                  />
                  <span>{preset.name}</span>
                </ContextMenuItem>
              ))}
            </ContextMenuSubContent>
          </ContextMenuSub>

          <ContextMenuItem
            className={noteMenuItemClass}
            onClick={() => {
              setNoteToMove(note);
              setMoveNoteModalOpen(true);
            }}
          >
            <RiFolderTransferLine className="size-3.5 text-muted-foreground" />
            <span>انتقال به پوشه</span>
          </ContextMenuItem>

          <ContextMenuItem
            className={noteMenuItemClass}
            onClick={() => handleDuplicateNote(note)}
          >
            <RiFileCopyLine className="size-3.5 text-muted-foreground" />
            <span>تکثیر</span>
          </ContextMenuItem>

          <ContextMenuSeparator />

          <ContextMenuItem
            className={`${noteMenuItemClass} ${noteMenuDangerClass}`}
            onClick={() => handleDeleteNote(note)}
          >
            <RiDeleteBinLine className="size-3.5" />
            <span>حذف یادداشت</span>
          </ContextMenuItem>
        </ContextMenuContent>
      </ContextMenu>
    );
  };

  const explorerBreadcrumb = (
    <nav
      aria-label="مسیر پوشه"
      className="desktop-no-drag flex min-w-0 items-center gap-0.5 overflow-x-auto text-[12px] no-scrollbar"
    >
      {trail.map((item, idx) => {
        const isLast = idx === trail.length - 1;
        const targetId = item.id === 'all_notes' ? null : item.id;
        const dropKey = targetId ?? 'root';
        return (
          <React.Fragment key={item.id ?? 'root'}>
            {idx > 0 && (
              <span aria-hidden="true" className="shrink-0 text-muted-foreground/40">
                ‹
              </span>
            )}
            <button
              type="button"
              onClick={() => setCurrentFolderId(item.id)}
              onDragOver={(e) => {
                if (item.id === 'all_notes') return;
                e.preventDefault();
                e.dataTransfer.dropEffect = 'move';
                setDragOverBoxId(dropKey);
              }}
              onDragLeave={() => setDragOverBoxId(null)}
              onDrop={(e) => {
                if (item.id === 'all_notes') return;
                void handleDropItemOnBox(e, targetId);
              }}
              title={item.title}
              className={cn(
                'inline-flex max-w-[160px] shrink-0 items-center gap-1 truncate rounded-full px-2 py-0.5 transition-colors',
                isLast
                  ? 'font-medium text-foreground'
                  : 'text-muted-foreground hover:bg-secondary/70 hover:text-foreground',
                dragOverBoxId === dropKey && 'bg-primary/20 text-foreground ring-1 ring-primary/50'
              )}
            >
              <span className="truncate">{item.title}</span>
            </button>
          </React.Fragment>
        );
      })}

      <DropdownMenu>
        <Tooltip content={currentBox ? 'گزینه‌های این پوشه' : 'گزینه‌ها'} side="bottom">
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              aria-label={currentBox ? 'گزینه‌های این پوشه' : 'گزینه‌های یادداشت‌ها'}
              className="flex size-6 shrink-0 items-center justify-center rounded-full text-muted-foreground outline-none transition-colors hover:bg-secondary/80 hover:text-foreground"
            >
              <RiArrowDownSLine className="size-3.5" />
            </button>
          </DropdownMenuTrigger>
        </Tooltip>
        <DropdownMenuContent align="start" sideOffset={6} className={noteMenuContentClass} style={{ zIndex: 700 }}>
          <DropdownMenuItem className={noteMenuItemClass} onClick={handleCreateNewNote}>
            <RiAddLine className="size-3.5 text-muted-foreground" />
            <span>یادداشت جدید</span>
          </DropdownMenuItem>
          {currentFolderId !== 'all_notes' && (
            <DropdownMenuItem className={noteMenuItemClass} onClick={startInlineFolder}>
              <RiFolderAddLine className="size-3.5 text-muted-foreground" />
              <span>{currentBox ? 'زیرپوشه جدید' : 'پوشه جدید'}</span>
            </DropdownMenuItem>
          )}
          {currentBox && (
            <>
              <DropdownMenuItem
                className={noteMenuItemClass}
                onClick={() => {
                  setBoxToEdit(currentBox);
                  setCreateBoxOpen(true);
                }}
              >
                <RiEditLine className="size-3.5 text-muted-foreground" />
                <span>تغییر نام و ظاهر</span>
              </DropdownMenuItem>
              <DropdownMenuSeparator className={noteMenuSeparatorClass} />
              <DropdownMenuItem
                className={`${noteMenuItemClass} ${noteMenuDangerClass}`}
                onClick={() => setBoxToDelete(currentBox)}
              >
                <RiDeleteBinLine className="size-3.5" />
                <span>حذف پوشه</span>
              </DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    </nav>
  );

  return (
    <div
      className="flex h-full w-full select-none overflow-hidden font-sans text-foreground"
      dir="rtl"
    >
      {headerSlot && !noteEditModalOpen && createPortal(explorerBreadcrumb, headerSlot)}

      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        {/* Inside a box the box itself owns the title and its actions, so the
            page keeps only the breadcrumb and its own toolbars stay for the
            notes gallery and the boxes root. */}
      {currentBox && (
        <div className="w-full shrink-0 px-5 pt-6 sm:px-6">{explorerBreadcrumb}</div>
      )}

        {/* EXPLORER HEADER: Woday-style page title + view/sort/add controls */}
      {!isInsideBox && (
      <div className="w-full shrink-0 px-5 pt-8 sm:px-6 sm:pt-10">
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
          {/* The title keeps a floor width, so a narrow window wraps the toolbar
              instead of cutting a short page name down to «باک…». */}
          <div className="flex min-w-0 items-center gap-2 sm:min-w-[8rem] sm:flex-1">
            {!isBoxesView ? (
              <h1 className="truncate font-darvish text-[22px] font-semibold leading-8 tracking-normal text-foreground sm:text-[24px]">
                یادداشت‌ها
              </h1>
            ) : !headerSlot ? (
              explorerBreadcrumb
            ) : (
              <h1 className="truncate font-darvish text-[22px] font-semibold leading-8 tracking-normal text-foreground sm:text-[24px]">
                {currentBox ? currentBox.title : 'باکس‌ها'}
              </h1>
            )}
          </div>

          {/* It may shrink, so a narrow column wraps the buttons onto a second
              line instead of pushing the last one off the edge. */}
          <div className="flex min-w-0 flex-wrap items-center gap-1.5">
            {isBoxesView && currentFolderId !== 'all_notes' && (
              <Tooltip content={currentBox ? 'ساخت زیرباکس' : 'ساخت باکس'} side="bottom">
                <button
                  type="button"
                  onClick={startInlineFolder}
                  className="flex h-8 items-center gap-1.5 rounded-full bg-secondary/70 px-3 text-[12px] font-medium text-foreground outline-none transition-colors hover:bg-secondary focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <RiFolderAddLine className="size-3.5 text-muted-foreground" />
                  <span>باکس جدید</span>
                </button>
              </Tooltip>
            )}

            {/* Grid / List switcher */}
            <Segmented
              ariaLabel="نحوه نمایش یادداشت‌ها"
              value={viewMode}
              onChange={changeViewMode}
              items={[
                {
                  value: 'grid',
                  icon: RiLayoutGridLine,
                  ariaLabel: 'نمایش کارتی',
                  title: 'نمایش کارتی',
                },
                {
                  value: 'list',
                  icon: RiListCheck,
                  ariaLabel: 'نمایش فهرستی',
                  title: 'نمایش فهرستی',
                },
              ]}
            />

            <DropdownMenu>
              <Tooltip content="مرتب‌سازی و گروه‌بندی" side="bottom">
                <DropdownMenuTrigger asChild>
                  <button
                    type="button"
                    aria-label="مرتب‌سازی"
                    className="flex size-8 items-center justify-center rounded-full bg-secondary/70 text-muted-foreground outline-none transition-colors hover:bg-secondary hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <RiSortAsc className="size-4" />
                  </button>
                </DropdownMenuTrigger>
              </Tooltip>

            <DropdownMenuContent align="end" sideOffset={6} className={noteMenuContentClass}>
              <div className="px-2 pb-1 pt-0.5 text-[10px] font-medium text-muted-foreground">
                یادداشت‌ها
              </div>
              {NOTE_SORT_OPTIONS.map((option) => (
                <DropdownMenuItem
                  key={option.value}
                  className={noteMenuItemClass}
                  onClick={() => changeNoteSort(option.value)}
                >
                  <span className="flex-1">{option.label}</span>
                  {noteSort === option.value && (
                    <RiCheckLine className="size-3.5 text-foreground" />
                  )}
                </DropdownMenuItem>
              ))}

              <DropdownMenuSeparator className={noteMenuSeparatorClass} />

              <div className="px-2 pb-1 pt-0.5 text-[10px] font-medium text-muted-foreground">
                پوشه‌ها
              </div>
              {FOLDER_SORT_OPTIONS.map((option) => (
                <DropdownMenuItem
                  key={option.value}
                  className={noteMenuItemClass}
                  onClick={() => changeFolderSort(option.value)}
                >
                  <span className="flex-1">{option.label}</span>
                  {folderSort === option.value && (
                    <RiCheckLine className="size-3.5 text-foreground" />
                  )}
                </DropdownMenuItem>
              ))}

              <DropdownMenuSeparator className={noteMenuSeparatorClass} />

              <div className="px-2 pb-1 pt-0.5 text-[10px] font-medium text-muted-foreground">
                گروه‌بندی یادداشت‌ها
              </div>
              {NOTE_GROUP_OPTIONS.map((option) => (
                <DropdownMenuItem
                  key={option.value}
                  className={noteMenuItemClass}
                  onClick={() => changeNoteGroup(option.value)}
                >
                  <span className="flex-1">{option.label}</span>
                  {noteGroup === option.value && (
                    <RiCheckLine className="size-3.5 text-foreground" />
                  )}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>

          {/* One control for a new note: the note itself, or the templates it
              can start from — managed right here, as in Notion. */}
          <div className="flex h-8 items-stretch overflow-hidden rounded-full bg-secondary/70">
            <button
              type="button"
              onClick={handleCreateNewNote}
              aria-label="یادداشت جدید"
              title="یادداشت جدید"
              className="flex items-center gap-1.5 px-3 text-[12px] font-medium text-foreground outline-none transition-colors hover:bg-secondary focus-visible:ring-2 focus-visible:ring-ring"
            >
              <RiAddLine className="size-3.5 text-muted-foreground" />
              <span>یادداشت</span>
            </button>

            <DropdownMenu open={templatesMenuOpen} onOpenChange={setTemplatesMenuOpen}>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  aria-label="ساخت یادداشت از تمپلیت"
                  title="تمپلیت‌ها"
                  className="flex w-7 items-center justify-center border-s border-border/60 text-muted-foreground outline-none transition-colors hover:bg-secondary hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <RiArrowDownSLine className="size-3.5" />
                </button>
              </DropdownMenuTrigger>

              <DropdownMenuContent
                align="end"
                sideOffset={6}
                className={`${noteMenuContentClass} w-72`}
              >
                <div className="px-2 pb-1 pt-0.5 text-[10px] font-medium text-muted-foreground">
                  تمپلیت‌های {currentTitle}
                </div>

                {templates.map((template) => (
                  <div key={template.id} className="flex items-center gap-0.5">
                    <DropdownMenuItem
                      className={`${noteMenuItemClass} min-w-0 flex-1`}
                      onClick={() => void handleCreateFromTemplateClick(template)}
                    >
                      <RiFileTextLine className="size-3.5 shrink-0 text-muted-foreground" />
                      <span className="min-w-0 flex-1 truncate">
                        {template.name?.trim() || 'بدون نام'}
                      </span>
                      <span className="shrink-0 text-[10px] text-subtle">
                        {templateUsageCaption(template)}
                      </span>
                    </DropdownMenuItem>

                    <DropdownMenuSub>
                      <DropdownMenuSubTrigger
                        aria-label={`مدیریت تمپلیت ${template.name?.trim() || 'بدون نام'}`}
                        className="size-7 justify-center rounded-md p-0 text-subtle"
                      >
                        <RiMoreLine className="size-3.5" />
                      </DropdownMenuSubTrigger>
                      <DropdownMenuSubContent className={`${noteMenuContentClass} w-56`}>
                        <DropdownMenuItem
                          className={noteMenuItemClass}
                          onClick={() => openTemplateEditor(template)}
                        >
                          <RiEditLine className="size-3.5 text-muted-foreground" />
                          <span>ویرایش تمپلیت</span>
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          className={noteMenuItemClass}
                          onClick={() => void handleDuplicateTemplate(template)}
                        >
                          <RiFileCopyLine className="size-3.5 text-muted-foreground" />
                          <span>تکثیر</span>
                        </DropdownMenuItem>
                        {template.id !== JOURNAL_TEMPLATE_ID && (
                          <DropdownMenuItem
                            className={`${noteMenuItemClass} ${noteMenuDangerClass}`}
                            onClick={() => void handleDeleteTemplate(template)}
                          >
                            <RiDeleteBinLine className="size-3.5" />
                            <span>حذف</span>
                          </DropdownMenuItem>
                        )}

                        <DropdownMenuSeparator className={noteMenuSeparatorClass} />

                        <div className="px-2 py-1 text-[10px] font-medium text-muted-foreground">
                          برای چه منظوری؟
                        </div>
                        <DropdownMenuItem
                          className={noteMenuItemClass}
                          onClick={() => void handleTemplateUsage(template, 'journal')}
                        >
                          <RiSunLine className="size-3.5 text-muted-foreground" />
                          <span className="flex-1">روزنوشت</span>
                          {templateUsageKind(template) === 'journal' && (
                            <RiCheckLine className="size-3.5" />
                          )}
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          className={noteMenuItemClass}
                          onClick={() => void handleTemplateUsage(template, 'new-note')}
                        >
                          <RiAddLine className="size-3.5 text-muted-foreground" />
                          <span className="flex-1">یادداشت جدید</span>
                          {templateUsageKind(template) === 'new-note' && (
                            <RiCheckLine className="size-3.5" />
                          )}
                        </DropdownMenuItem>
                        {currentBox && (
                          <DropdownMenuItem
                            className={noteMenuItemClass}
                            onClick={() =>
                              void handleTemplateUsage(template, folderUsage(currentBox.id))
                            }
                          >
                            <RiFolderOpenLine className="size-3.5 shrink-0 text-muted-foreground" />
                            <span className="min-w-0 flex-1 truncate">
                              پیش‌فرض «{currentBox.title}»
                            </span>
                            {templateFolderId(template) === currentBox.id && (
                              <RiCheckLine className="size-3.5" />
                            )}
                          </DropdownMenuItem>
                        )}
                        <DropdownMenuItem
                          className={noteMenuItemClass}
                          onClick={() => void handleTemplateUsage(template, '')}
                        >
                          <span className="flex-1">بدون پیش‌فرض</span>
                          {templateUsageKind(template) === 'manual' && (
                            <RiCheckLine className="size-3.5" />
                          )}
                        </DropdownMenuItem>
                      </DropdownMenuSubContent>
                    </DropdownMenuSub>
                  </div>
                ))}

                {templates.length === 0 && (
                  <p className="px-2 py-1.5 text-[11px] text-muted-foreground">
                    هنوز تمپلیتی نساخته‌ای.
                  </p>
                )}

                <DropdownMenuSeparator className={noteMenuSeparatorClass} />

                <DropdownMenuItem
                  className={noteMenuItemClass}
                  onClick={() => void handleNewTemplate()}
                >
                  <RiAddLine className="size-3.5 text-muted-foreground" />
                  <span>تمپلیت جدید</span>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
          </div>
        </div>
      </div>
      )}

      {/* PROJECT: the notes page, plus its own progress, tasks and board. */}
      {isProject && currentBox && (
        <div className="w-full shrink-0 px-5 pt-4 sm:px-6">
          <ProjectHeader
            box={currentBox}
            boxes={boxes}
            tasks={projectTasks}
            onChanged={reloadProject}
            onEdit={() => {
              setBoxToEdit(currentBox);
              setCreateBoxOpen(true);
            }}
          />

          <div
            role="tablist"
            aria-label="بخش‌های پروژه"
            className="mt-3 flex items-center gap-1 border-b border-border/60"
          >
            {(
              [
                ['notes', 'یادداشت‌ها'],
                ['tasks', 'کارها'],
                ['board', 'برد'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={projectTab === key}
                onClick={() => setProjectTab(key)}
                className={`-mb-px rounded-t-md border-b-2 px-2.5 py-1.5 text-[12px] font-medium transition-colors ${
                  projectTab === key
                    ? 'border-foreground text-foreground'
                    : 'border-transparent text-muted-foreground hover:text-foreground'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* BODY */}
      <ContextMenu>
        <ContextMenuTrigger asChild>
          <div className="min-h-0 flex-1 overflow-y-auto no-scrollbar" data-note-scroll>
        <div className="mx-auto flex w-full flex-col gap-6 px-5 pb-24 pt-6 sm:px-6 sm:pb-10">
          {currentBox && !isProject ? (
            <BoxWorkspaceView
              box={currentBox}
              allBoxes={boxes}
              notes={notes}
              tagsMap={tagsMap}
              onOpenNote={(note) => openNoteInPeek(note)}
              onOpenTask={(task) => setProjectTaskToEdit(task)}
              onOpenBox={(boxId) => setCurrentFolderId(boxId)}
              onCreateNoteInBox={() => void handleCreateNewNote()}
              onCreateSubBox={(parentId) => handleOpenCreateBox(parentId)}
              onEditBox={(b) => {
                setBoxToEdit(b);
                setCreateBoxOpen(true);
              }}
              onDeleteBox={(b) => setBoxToDelete(b)}
              onBoxesChanged={() => void loadData()}
            />
          ) : isProject && currentBox && projectTab !== 'notes' ? (
            <div className="w-full">
              {projectTab === 'tasks' ? (
                <ProjectTasks
                  box={currentBox}
                  boxes={boxes}
                  tasks={projectTasks}
                  onOpenTask={setProjectTaskToEdit}
                  onChanged={reloadProject}
                />
              ) : (
                <ProjectBoard
                  box={currentBox}
                  boxes={boxes}
                  tasks={projectTasks}
                  onOpenTask={setProjectTaskToEdit}
                  onChanged={() => void reloadProject()}
                />
              )}
            </div>
          ) : (
            <>
          {/* BOXES / FOLDERS: only shown in the dedicated Boxes section, never in flat Notes */}
          {isBoxesView &&
            currentFolderId !== 'all_notes' &&
            (currentFolderId === null || folderBoxes.length > 0 || inlineFolderOpen) && (
            <section className="flex flex-col gap-2">
              <button
                type="button"
                onClick={() => setFoldersExpanded((prev) => !prev)}
                aria-expanded={foldersExpanded}
                className="inline-flex w-fit items-center gap-1.5 rounded-md px-0.5 py-0.5 text-[12.5px] font-semibold text-foreground outline-none transition-colors hover:text-foreground/80"
              >
                <RiArrowDownSLine
                  className={cn(
                    'size-4 text-muted-foreground transition-transform duration-150',
                    !foldersExpanded && 'rotate-90'
                  )}
                />
                <span>باکس‌ها</span>
                {folderBoxes.length > 0 && (
                  <span className="text-[11px] font-normal tabular-nums text-subtle">
                    {toPersianDigits(folderBoxes.length)}
                  </span>
                )}
              </button>

              {foldersExpanded && (
              <div className="grid grid-cols-[repeat(auto-fill,minmax(204px,1fr))] gap-2">
                {sortedFolderBoxes.map((box) => (
                  <ContextMenu key={box.id}>
                    <ContextMenuTrigger asChild>
                      <div className="min-w-0" onContextMenu={(e) => e.stopPropagation()}>
                        <FolderTile
                          title={box.title}
                          countLabel={folderCountLabel(box.id)}
                          thumbnail={<BoxThumbnail box={box} size="sm" />}
                          onOpen={() => setCurrentFolderId(box.id)}
                          onCreateSubfolder={() => handleOpenCreateBox(box.id)}
                          onEdit={() => {
                            setBoxToEdit(box);
                            setCreateBoxOpen(true);
                          }}
                          onDelete={() => setBoxToDelete(box)}
                          isDropTarget={dragOverBoxId === box.id}
                          onDragStartFolder={(e) => {
                            e.dataTransfer.setData('text/folder-id', box.id);
                            e.dataTransfer.effectAllowed = 'move';
                          }}
                          onDragOverItem={(e) => {
                            e.preventDefault();
                            e.dataTransfer.dropEffect = 'move';
                            setDragOverBoxId(box.id);
                          }}
                          onDragLeaveItem={() => setDragOverBoxId(null)}
                          onDropItem={(e) => void handleDropItemOnBox(e, box.id)}
                        />
                      </div>
                    </ContextMenuTrigger>

                    <ContextMenuContent className="w-44">
                      <ContextMenuItem
                        className={noteMenuItemClass}
                        onClick={() => setCurrentFolderId(box.id)}
                      >
                        <RiFolderOpenLine className="size-3.5 text-muted-foreground" />
                        <span>باز کردن</span>
                      </ContextMenuItem>

                      <ContextMenuItem
                        className={noteMenuItemClass}
                        onClick={() => handleOpenCreateBox(box.id)}
                      >
                        <RiFolderAddLine className="size-3.5 text-muted-foreground" />
                        <span>زیرپوشه</span>
                      </ContextMenuItem>

                      <ContextMenuItem
                        className={noteMenuItemClass}
                        onClick={() => {
                          setBoxToEdit(box);
                          setCreateBoxOpen(true);
                        }}
                      >
                        <RiEditLine className="size-3.5 text-muted-foreground" />
                        <span>ویرایش</span>
                      </ContextMenuItem>

                      <ContextMenuSeparator />

                      <ContextMenuItem
                        className={`${noteMenuItemClass} ${noteMenuDangerClass}`}
                        onClick={() => setBoxToDelete(box)}
                      >
                        <RiDeleteBinLine className="size-3.5" />
                        <span>حذف</span>
                      </ContextMenuItem>
                    </ContextMenuContent>
                  </ContextMenu>
                ))}

                {inlineFolderOpen ? (
                  <div className="flex h-12 w-full items-center gap-2 rounded-[14px] border border-primary/50 bg-secondary/45 px-2.5">
                    <span className="flex size-8 shrink-0 items-center justify-center rounded-[8px] bg-secondary/60 text-muted-foreground">
                      <RiFolderAddLine className="size-4" />
                    </span>
                    <input
                      ref={inlineFolderInputRef}
                      type="text"
                      value={inlineFolderName}
                      disabled={inlineFolderBusy}
                      onChange={(e) => setInlineFolderName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          void submitInlineFolder();
                        } else if (e.key === 'Escape') {
                          e.preventDefault();
                          setInlineFolderOpen(false);
                          setInlineFolderName('');
                        }
                      }}
                      onBlur={() => {
                        if (!inlineFolderName.trim()) {
                          setInlineFolderOpen(false);
                        } else {
                          void submitInlineFolder();
                        }
                      }}
                      placeholder="نام پوشه…"
                      className="min-w-0 flex-1 bg-transparent text-[13px] font-medium text-foreground outline-none placeholder:text-subtle"
                    />
                    <Tooltip content="ساخت با آیکون و رنگ" side="top">
                      <button
                        type="button"
                        onMouseDown={(e) => {
                          e.preventDefault();
                          setInlineFolderOpen(false);
                          handleOpenCreateBox(currentBox?.id ?? null);
                        }}
                        aria-label="ساخت با ظاهر دلخواه"
                        className="flex size-7 shrink-0 items-center justify-center rounded-full text-subtle transition-colors hover:bg-secondary hover:text-foreground"
                      >
                        <RiPaletteLine className="size-3.5" />
                      </button>
                    </Tooltip>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={startInlineFolder}
                    className="group flex h-12 w-full items-center gap-2.5 rounded-[14px] border border-dashed border-border/70 px-2.5 text-right outline-none transition-colors hover:border-border hover:bg-secondary/40 focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <span className="flex size-8 shrink-0 items-center justify-center rounded-[8px] border border-border/60 text-muted-foreground transition-colors group-hover:border-foreground/30 group-hover:text-foreground">
                      <RiAddLine className="size-4" />
                    </span>
                    <span className="truncate text-[13px] font-medium text-muted-foreground transition-colors group-hover:text-foreground">
                      {currentBox ? 'زیرپوشه' : 'پوشه جدید'}
                    </span>
                  </button>
                )}
              </div>
              )}
            </section>
          )}

          {/* NOTES: flat tag-filtered view in Notes, or folder-scoped list in Boxes */}
          <section className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {isBoxesView && (
                <button
                  type="button"
                  onClick={() => setNotesExpanded((prev) => !prev)}
                  aria-expanded={notesExpanded}
                  aria-label={notesExpanded ? 'جمع کردن یادداشت‌ها' : 'باز کردن یادداشت‌ها'}
                  className="flex size-7 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-secondary/70 hover:text-foreground"
                >
                  <RiArrowDownSLine
                    className={cn(
                      'size-4 transition-transform duration-150',
                      !notesExpanded && 'rotate-90'
                    )}
                  />
                </button>
              )}

              {(
                !isBoxesView
                  ? ([
                      { id: 'all', label: 'همه', Icon: RiFileTextLine },
                      { id: 'pinned', label: 'پین‌شده', Icon: RiStarLine },
                      { id: 'recent', label: 'اخیر', Icon: RiTimeLine },
                      { id: 'unfiled', label: 'بدون برچسب', Icon: RiHashtag },
                    ] as const)
                  : ([
                      { id: 'all', label: 'همه', Icon: RiFileTextLine },
                      { id: 'recent', label: 'آخرین‌ها', Icon: RiTimeLine },
                      { id: 'pinned', label: 'پین‌شده', Icon: RiStarLine },
                    ] as const)
              ).map(({ id, label, Icon }) => {
                const active = explorerTab === id && !selectedTagId;
                return (
                  <Chip
                    key={id}
                    active={active}
                    icon={Icon}
                    onClick={() => {
                      setSelectedTagId(null);
                      changeExplorerTab(id);
                    }}
                  >
                    {label}
                  </Chip>
                );
              })}

              {!isBoxesView && availableNoteTags.length > 0 && (
                <>
                  <span className="mx-1 hidden h-4 w-px bg-border/70 sm:block" aria-hidden="true" />
                  {availableNoteTags.map(({ tag, count }) => {
                    const active = selectedTagId === tag.id;
                    const color = getTagColor(tag);
                    return (
                      <Chip
                        key={tag.id}
                        active={active}
                        icon={RiHashtag}
                        count={toPersianDigits(count)}
                        onClick={() => {
                          setSelectedTagId((prev) => (prev === tag.id ? null : tag.id));
                          setNotesExpanded(true);
                        }}
                        toneClassName={cn(color.tint, color.text)}
                        className="px-2.5 hover:opacity-85"
                      >
                        {tag.name}
                      </Chip>
                    );
                  })}
                </>
              )}
            </div>

            {notesExpanded && (displayedNotes.length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-[16px] border border-dashed border-border/60 bg-secondary/15 px-6 py-12 text-center">
                <span className="flex size-11 items-center justify-center rounded-2xl bg-secondary/70 text-muted-foreground">
                  <RiFileTextLine className="size-5" />
                </span>
                <p className="mt-3 text-[13px] font-medium text-foreground">
                  {explorerTab === 'pinned'
                    ? 'یادداشت منتخبی نیست'
                    : currentBox
                    ? `«${currentBox.title}» خالی است`
                    : 'یادداشتی اینجا نیست'}
                </p>
                <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={handleCreateNewNote}
                    className="flex h-8 items-center gap-1.5 rounded-full bg-secondary/80 px-3.5 text-[12px] font-medium text-foreground transition-colors hover:bg-secondary"
                  >
                    <RiAddLine className="size-3.5 text-muted-foreground" />
                    <span>یادداشت</span>
                  </button>
                  {currentFolderId !== 'all_notes' && (
                    <button
                      type="button"
                      onClick={startInlineFolder}
                      className="flex h-8 items-center gap-1.5 rounded-full border border-border/70 px-3.5 text-[12px] font-medium text-muted-foreground transition-colors hover:bg-secondary/50 hover:text-foreground"
                    >
                      <RiFolderAddLine className="size-3.5" />
                      <span>پوشه</span>
                    </button>
                  )}
                </div>
              </div>
            ) : (
              groupedNotes.map((group, groupIndex) => (
                <div key={group.key} className="flex flex-col gap-2">
                  {noteGroup !== 'none' && (
                    <h3 className="flex items-baseline gap-1.5 px-0.5 pt-1 text-[11.5px] font-medium text-muted-foreground">
                      <span>{group.title}</span>
                      <span className="text-[10.5px] tabular-nums">
                        {toPersianDigits(group.notes.length)}
                      </span>
                    </h3>
                  )}

                  {viewMode === 'list' ? (
                    <div className="flex flex-col gap-1.5">{group.notes.map(renderNoteItem)}</div>
                  ) : (
                    <NotesMasonry>
                      {group.notes.map(renderNoteItem)}
                      {groupIndex === groupedNotes.length - 1 && (
                        <NewNoteCard
                          key="new-note-card"
                          onClick={handleCreateNewNote}
                        />
                      )}
                    </NotesMasonry>
                  )}
                </div>
              ))
            ))}
          </section>
            </>
          )}
        </div>
          </div>
        </ContextMenuTrigger>

        <ContextMenuContent className="w-52">
          <ContextMenuItem className={noteMenuItemClass} onClick={handleCreateNewNote}>
            <RiAddLine className="size-3.5 text-muted-foreground" />
            <span>یادداشت جدید</span>
          </ContextMenuItem>

          {currentFolderId !== 'all_notes' && (
            <ContextMenuItem
              className={noteMenuItemClass}
              onClick={() => handleOpenCreateBox(currentBox?.id ?? null)}
            >
              <RiFolderAddLine className="size-3.5 text-muted-foreground" />
              <span>{currentBox ? 'زیرپوشه جدید' : 'پوشه جدید'}</span>
            </ContextMenuItem>
          )}

          <ContextMenuSeparator />

          <ContextMenuSub>
            <ContextMenuSubTrigger className={noteMenuItemClass}>
              <RiSortAsc className="size-3.5 text-muted-foreground" />
              <span>مرتب‌سازی یادداشت‌ها</span>
            </ContextMenuSubTrigger>
            <ContextMenuSubContent className="w-48">
              {NOTE_SORT_OPTIONS.map((option) => (
                <ContextMenuItem
                  key={option.value}
                  className={noteMenuItemClass}
                  onClick={() => changeNoteSort(option.value)}
                >
                  <span className="flex-1">{option.label}</span>
                  {noteSort === option.value && (
                    <span className="size-1.5 rounded-full bg-foreground" />
                  )}
                </ContextMenuItem>
              ))}
            </ContextMenuSubContent>
          </ContextMenuSub>

          <ContextMenuSub>
            <ContextMenuSubTrigger className={noteMenuItemClass}>
              <RiFolderOpenLine className="size-3.5 text-muted-foreground" />
              <span>گروه‌بندی یادداشت‌ها</span>
            </ContextMenuSubTrigger>
            <ContextMenuSubContent className="w-48">
              {NOTE_GROUP_OPTIONS.map((option) => (
                <ContextMenuItem
                  key={option.value}
                  className={noteMenuItemClass}
                  onClick={() => changeNoteGroup(option.value)}
                >
                  <span className="flex-1">{option.label}</span>
                  {noteGroup === option.value && (
                    <span className="size-1.5 rounded-full bg-foreground" />
                  )}
                </ContextMenuItem>
              ))}
            </ContextMenuSubContent>
          </ContextMenuSub>
        </ContextMenuContent>
      </ContextMenu>
      </div>

      {projectTaskToEdit && (
        <TaskEditModal
          task={projectTaskToEdit}
          isOpen
          onClose={() => setProjectTaskToEdit(null)}
          onSaved={() => void reloadProject()}
        />
      )}

      {/* MODALS */}
      <CreateBoxSheet
        isOpen={createBoxOpen}
        onClose={() => {
          setCreateBoxOpen(false);
          setBoxToEdit(null);
          setTargetParentBoxId(null);
        }}
        onSaved={() => {
          loadData();
          setCreateBoxOpen(false);
          setBoxToEdit(null);
          setTargetParentBoxId(null);
        }}
        editBox={boxToEdit}
        parentId={targetParentBoxId}
        onRequestDelete={(box) => {
          setCreateBoxOpen(false);
          setBoxToEdit(null);
          setTargetParentBoxId(null);
          setBoxToDelete(box);
        }}
      />

      <MoveNoteModal
        isOpen={moveNoteModalOpen}
        note={noteToMove}
        boxes={boxes}
        boxNotesCountMap={boxNotesCountMap}
        onClose={() => {
          setMoveNoteModalOpen(false);
          setNoteToMove(null);
        }}
        onMoved={loadData}
      />

      <DeleteConfirmSheet
        isOpen={Boolean(boxToDelete)}
        title={
          boxToDelete?.kind === 'goal'
            ? 'حذف هدف'
            : boxToDelete?.kind === 'project'
              ? 'حذف پروژه'
              : 'حذف پوشه'
        }
        itemTitle={boxToDelete?.title}
        description={
          boxToDelete?.kind && boxToDelete.kind !== 'folder'
            ? 'کارها و یادداشت‌های این مورد پاک نمی‌شوند؛ فقط از آن جدا می‌شوند. زیرمجموعه‌ها هم حذف می‌شوند.'
            : 'زیرپوشه‌های این پوشه هم حذف می‌شوند. یادداشت‌های داخل آن‌ها پاک نمی‌شوند و به ریشه منتقل می‌شوند.'
        }
        confirmLabel={
          boxToDelete?.kind === 'goal'
            ? 'حذف هدف'
            : boxToDelete?.kind === 'project'
              ? 'حذف پروژه'
              : 'حذف پوشه'
        }
        onConfirm={handleConfirmDeleteBox}
        onClose={() => setBoxToDelete(null)}
      />
    </div>
  );
};
