import React, { createContext, useContext, useState, useEffect, useCallback, useMemo, useRef } from 'react';
import type { Note, Tag, Box } from '@/types/models';
import type { NotionViewMode } from './NoteEditModal';
import { noteRepo, tagRepo, boxRepo } from '@/repositories';
import { DATA_CHANGED_EVENT } from '@/lib/ai/refresh';
import { toast } from '@/lib/toast';
import { navigate, parseHash, useRoute } from '@/lib/router';
import { loadNoteTemplates, pickTemplateFor, type NoteTemplate } from '@/lib/noteTemplates';

export type NoteDisplayMode = 'peek' | 'page';

interface NotebookContextType {
  notes: Note[];
  boxes: Box[];
  tagsMap: Record<string, Tag>;
  currentFolderId: string | null | 'all_notes';
  setCurrentFolderId: (id: string | null | 'all_notes') => void;
  boxNotesCountMap: Record<string, number>;
  editingNote: Note | null;
  setEditingNote: (note: Note | null) => void;
  noteEditModalOpen: boolean;
  setNoteEditModalOpen: (open: boolean) => void;
  noteViewModeOverride: NotionViewMode | null;
  setNoteViewModeOverride: (mode: NotionViewMode | null) => void;
  /** How the active note is displayed: side-peek panel (first click) or full workspace page (expanded). */
  noteDisplayMode: NoteDisplayMode;
  setNoteDisplayMode: (mode: NoteDisplayMode) => void;
  openNoteInPeek: (note: Note) => void;
  openNoteInPage: (note: Note) => void;
  expandNoteToPage: () => void;
  closeNote: () => void;
  createBoxOpen: boolean;
  setCreateBoxOpen: (open: boolean) => void;
  boxToEdit: Box | null;
  setBoxToEdit: (box: Box | null) => void;
  targetParentBoxId: string | null;
  setTargetParentBoxId: (id: string | null) => void;
  loadData: () => Promise<void>;
  /** Starts a new note (from its automatic template, if one is assigned) and opens it. */
  handleCreateNewNote: () => void;
  /** Creates a note in the current folder with the given starting body. */
  createNoteWithBody: (body: string, title?: string) => Promise<void>;
  editingTemplate: NoteTemplate | null;
  setEditingTemplate: (template: NoteTemplate | null) => void;
  templateEditorOpen: boolean;
  setTemplateEditorOpen: (open: boolean) => void;
  handleOpenCreateBox: (parentId?: string | null) => void;
  handleDropOnBox: (noteId: string, targetBoxId: string | null) => Promise<void>;
}

const NotebookContext = createContext<NotebookContextType | null>(null);

export const NotebookProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [notes, setNotes] = useState<Note[]>([]);
  const [boxes, setBoxes] = useState<Box[]>([]);
  const [tagsMap, setTagsMap] = useState<Record<string, Tag>>({});

  // The address is the source of truth for "which folder" and "which note", so
  // back/forward and the sidebar highlight never drift apart.
  const { route } = useRoute();
  const [currentFolderId, setFolderIdState] = useState<string | null | 'all_notes'>(
    () => parseHash(window.location.hash).folderId
  );

  const [editingNote, setEditingNote] = useState<Note | null>(null);
  const [noteEditModalOpen, setNoteEditModalOpen] = useState(false);
  const [noteViewModeOverride, setNoteViewModeOverride] = useState<NotionViewMode | null>(null);
  const [noteDisplayMode, setNoteDisplayMode] = useState<NoteDisplayMode>('peek');

  const openNoteInPeek = useCallback((note: Note) => {
    setEditingNote(note);
    setNoteViewModeOverride('side-peek');
    setNoteDisplayMode('peek');
    setNoteEditModalOpen(true);
  }, []);

  const openNoteInPage = useCallback((note: Note) => {
    setEditingNote(note);
    setNoteViewModeOverride('fullscreen');
    setNoteDisplayMode('page');
    setNoteEditModalOpen(true);
  }, []);

  const expandNoteToPage = useCallback(() => {
    setNoteViewModeOverride('fullscreen');
    setNoteDisplayMode('page');
  }, []);

  const closeNote = useCallback(() => {
    setNoteEditModalOpen(false);
    setEditingNote(null);
    setNoteViewModeOverride(null);
  }, []);

  const [createBoxOpen, setCreateBoxOpen] = useState(false);
  const [boxToEdit, setBoxToEdit] = useState<Box | null>(null);
  const [targetParentBoxId, setTargetParentBoxId] = useState<string | null>(null);

  // A template opens in the real note editor, app-wide: "new note" exists in
  // the notebook, the sidebar and the dock, and all of them reach this state.
  const [editingTemplate, setEditingTemplate] = useState<NoteTemplate | null>(null);
  const [templateEditorOpen, setTemplateEditorOpen] = useState(false);

  const loadData = useCallback(async () => {
    try {
      const [allNotes, allBoxes, allTags] = await Promise.all([
        noteRepo.list(),
        boxRepo.list(),
        tagRepo.listAll(),
      ]);

      // Every box is a real place: a plain folder, a project or a goal. All of
      // them (and the notes inside them) belong in the tree, or a box that was
      // made on purpose becomes unreachable.
      const boxIds = new Set(allBoxes.map((b) => b.id));
      const visibleNotes = allNotes.filter((n) => !n.box_id || boxIds.has(n.box_id));

      // Heal existing boxes in database: fix typo 'Bix 2.png' and remove badge_icon
      for (const b of allBoxes) {
        let changed = false;
        const patch: Partial<Box> = {};

        if (!b.image || b.image === 'Bix 2.png') {
          patch.image = b.image === 'Bix 2.png' ? 'Box 2.png' : 'Box 1.png';
          b.image = patch.image;
          changed = true;
        }

        if (b.badge_icon) {
          patch.badge_icon = undefined;
          b.badge_icon = undefined;
          changed = true;
        }

        // The starter guide was a plain box in older builds; it is the project
        // that teaches progress, so existing installs get the same start.
        if (!b.kind && b.title === 'راهنمای جعبه') {
          patch.kind = 'project';
          patch.status = b.status ?? 'active';
          b.kind = 'project';
          b.status = patch.status;
          changed = true;
        }

        if (changed) {
          await boxRepo.update(b.id, patch);
        }
      }

      const tMap: Record<string, Tag> = {};
      allTags.forEach((t) => (tMap[t.id] = t));

      setNotes(visibleNotes);
      setBoxes(allBoxes);
      setTagsMap(tMap);
    } catch (err) {
      console.error('Failed to load notebook data:', err);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // A write from the assistant or an MCP client happens behind the notebook's
  // back, so it re-reads its lists when one is announced.
  useEffect(() => {
    const refresh = () => {
      void loadData();
    };
    window.addEventListener(DATA_CHANGED_EVENT, refresh);
    return () => window.removeEventListener(DATA_CHANGED_EVENT, refresh);
  }, [loadData]);

  const setCurrentFolderId = useCallback((id: string | null | 'all_notes') => {
    setFolderIdState(id);
    navigate({ tab: 'notebook', folderId: id, noteId: null });
  }, []);

  /** Set by a local open, so the URL sync below does not close it again. */
  const pendingOpenRef = useRef<string | null>(null);
  /** The note id the address showed last: a close must not reopen itself. */
  const routeNoteIdRef = useRef<string | null | undefined>(undefined);
  /** A deep-linked note that was not in memory yet (a cold load). */
  const coldLinkRef = useRef<string | null>(null);
  /** Where the note was opened from, so closing it lands back there. */
  const returnHashRef = useRef<string | null>(null);

  // Address → folder.
  useEffect(() => {
    if (route.tab !== 'notebook' || route.noteId) return;
    setFolderIdState((previous) => (previous === route.folderId ? previous : route.folderId));
  }, [route.tab, route.folderId, route.noteId]);

  // Sync editingNote display mode when legacy callers use setNoteViewModeOverride directly.
  useEffect(() => {
    if (noteViewModeOverride === 'fullscreen') {
      setNoteDisplayMode('page');
    } else if (noteViewModeOverride === 'side-peek') {
      setNoteDisplayMode('peek');
    }
  }, [noteViewModeOverride]);

  // Keep the open editingNote fresh when notes reload (e.g. cover/background/tags changed).
  useEffect(() => {
    if (!editingNote?.id) return;
    const latest = notes.find((n) => n.id === editingNote.id);
    if (latest && latest.updated_at !== editingNote.updated_at) {
      setEditingNote(latest);
    }
  }, [notes, editingNote?.id, editingNote?.updated_at]);

  // An opened note in full page mode → address. Peek mode leaves the gallery URL intact.
  useEffect(() => {
    if (!noteEditModalOpen || !editingNote || noteDisplayMode !== 'page') return;
    const current = parseHash(window.location.hash);
    if (current.noteId === editingNote.id) {
      pendingOpenRef.current = null;
      return;
    }
    pendingOpenRef.current = editingNote.id;
    // The address of the note being left is not where the new one came from:
    // keeping the older target means closing lands where the person started.
    if (!current.noteId) returnHashRef.current = window.location.hash || '#/notes';
    navigate({
      tab: 'notebook',
      folderId: null,
      noteId: editingNote.id,
    });
  }, [noteEditModalOpen, editingNote, noteDisplayMode]);

  // Address → an opened note. This is what makes the browser Back button close
  // the note and land on the gallery (or day) the person came from.
  useEffect(() => {
    // A local open already chose the note on screen; its address is one commit
    // away. Reading the older address here would put the note being left back
    // on screen and start a fight between the two effects that never settles.
    if (pendingOpenRef.current) {
      if (route.noteId !== pendingOpenRef.current) return;
      pendingOpenRef.current = null;
    }

    const previousRouteNoteId = routeNoteIdRef.current;
    routeNoteIdRef.current = route.noteId;

    if (!route.noteId) {
      coldLinkRef.current = null;
      if (noteEditModalOpen && noteDisplayMode === 'page') {
        setNoteEditModalOpen(false);
        setEditingNote(null);
        setNoteViewModeOverride(null);
      }
      return;
    }

    if (editingNote?.id === route.noteId) {
      pendingOpenRef.current = null;
      return;
    }

    // A closed note stays in the address for one commit while the address heads
    // back to its folder; opening it here would immediately undo the close.
    if (
      !noteEditModalOpen &&
      previousRouteNoteId === route.noteId &&
      coldLinkRef.current !== route.noteId
    ) {
      return;
    }

    const found = notes.find((note) => note.id === route.noteId);
    // A reload keeps the note's address but the notes arrive a moment later:
    // without the marker this second pass would think the note was just closed.
    if (!found) {
      coldLinkRef.current = route.noteId;
      return;
    }
    coldLinkRef.current = null;
    setEditingNote(found);
    setNoteDisplayMode('page');
    setNoteViewModeOverride('fullscreen');
    setNoteEditModalOpen(true);
  }, [route.noteId, notes, editingNote?.id, noteEditModalOpen, noteDisplayMode]);

  // Closing the window drops the note from the address. Replace, so Back does
  // not simply reopen what was just closed. `wasOpenRef` keeps a cold deep link
  // alive: on the first render the note opens one effect above this one.
  const wasOpenRef = useRef(false);
  useEffect(() => {
    if (noteEditModalOpen) {
      wasOpenRef.current = true;
      return;
    }
    if (!wasOpenRef.current) return;
    wasOpenRef.current = false;
    const current = parseHash(window.location.hash);
    if (!current.noteId) return;
    // A note opened from Today or a task returns there, not to the notebook.
    const from = returnHashRef.current ? parseHash(returnHashRef.current) : current;
    const target = from.noteId ? { ...from, noteId: null } : from;
    navigate({ ...target, noteId: null }, true);
  }, [noteEditModalOpen]);

  const boxNotesCountMap = useMemo(() => {
    const map: Record<string, number> = {};
    boxes.forEach((b) => (map[b.id] = 0));
    notes.forEach((n) => {
      if (n.box_id && map[n.box_id] !== undefined) {
        map[n.box_id]++;
      }
    });
    return map;
  }, [boxes, notes]);

  const createNoteWithBody = useCallback(
    async (
      body: string,
      title = '',
      /** A template's own look, carried into the note it starts. */
      appearance?: { icon?: string; cover?: string; color?: string }
    ) => {
      try {
        const targetBoxId =
          currentFolderId && currentFolderId !== 'all_notes' ? currentFolderId : null;
        const created = await noteRepo.create({
          entry_id: null,
          box_id: targetBoxId,
          type: 'note',
          title,
          body,
          tag_ids: [],
          ...(appearance?.icon ? { icon: appearance.icon } : {}),
          ...(appearance?.cover ? { cover: appearance.cover } : {}),
          ...(appearance?.color ? { color: appearance.color } : {}),
        });
        await loadData();
        setEditingNote(created);
        setNoteViewModeOverride('fullscreen');
        setNoteEditModalOpen(true);
      } catch (err) {
        console.error('Failed to create new note:', err);
        toast.error('خطا در ایجاد یادداشت جدید');
      }
    },
    [currentFolderId, loadData]
  );

  /**
   * One step: a new note with whatever body fits this spot. A template marked
   * for this folder, or for new notes, is used; otherwise it starts blank.
   */
  const handleCreateNewNote = useCallback(() => {
    void (async () => {
      try {
        const templates = await loadNoteTemplates();
        const targetBoxId =
          currentFolderId && currentFolderId !== 'all_notes' ? currentFolderId : null;
        const template =
          pickTemplateFor(templates, { kind: 'folder', folderId: targetBoxId }) ??
          pickTemplateFor(templates, { kind: 'new-note' });
        await createNoteWithBody(
          template?.body ?? '',
          '',
          template
            ? {
                icon: template.icon,
                cover: template.cover,
                color:
                  template.cover && !template.cover.startsWith('data:')
                    ? template.cover
                    : undefined,
              }
            : undefined
        );
      } catch (err) {
        console.error('Failed to start a new note:', err);
        await createNoteWithBody('');
      }
    })();
  }, [currentFolderId, createNoteWithBody]);

  const handleOpenCreateBox = (parentBoxId?: string | null) => {
    setBoxToEdit(null);
    setTargetParentBoxId(
      parentBoxId !== undefined
        ? parentBoxId
        : currentFolderId && currentFolderId !== 'all_notes'
        ? currentFolderId
        : null
    );
    setCreateBoxOpen(true);
  };

  const handleDropOnBox = async (noteId: string, targetBoxId: string | null) => {
    try {
      await noteRepo.update(noteId, { box_id: targetBoxId });
      const targetBox = targetBoxId ? boxes.find((b) => b.id === targetBoxId) : null;
      const boxTitle = targetBox ? targetBox.title : 'ریشه';
      toast.show(`یادداشت به «${boxTitle}» منتقل شد`);
      loadData();
    } catch (err) {
      console.error('Failed to move note on drop:', err);
      toast.error('خطا در جابه‌جایی یادداشت');
    }
  };

  const value = useMemo(
    () => ({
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
      noteViewModeOverride,
      setNoteViewModeOverride,
      noteDisplayMode,
      setNoteDisplayMode,
      openNoteInPeek,
      openNoteInPage,
      expandNoteToPage,
      closeNote,
      createBoxOpen,
      setCreateBoxOpen,
      boxToEdit,
      setBoxToEdit,
      targetParentBoxId,
      setTargetParentBoxId,
      loadData,
      handleCreateNewNote,
      createNoteWithBody,
      editingTemplate,
      setEditingTemplate,
      templateEditorOpen,
      setTemplateEditorOpen,
      handleOpenCreateBox,
      handleDropOnBox,
    }),
    [
      notes,
      boxes,
      tagsMap,
      currentFolderId,
      setCurrentFolderId,
      boxNotesCountMap,
      editingNote,
      noteEditModalOpen,
      noteViewModeOverride,
      noteDisplayMode,
      openNoteInPeek,
      openNoteInPage,
      expandNoteToPage,
      closeNote,
      createBoxOpen,
      boxToEdit,
      targetParentBoxId,
      loadData,
      handleCreateNewNote,
      createNoteWithBody,
      editingTemplate,
      templateEditorOpen,
      handleOpenCreateBox,
      handleDropOnBox,
    ]
  );

  return <NotebookContext.Provider value={value}>{children}</NotebookContext.Provider>;
};

export const useNotebook = () => {
  const ctx = useContext(NotebookContext);
  if (!ctx) {
    throw new Error('useNotebook must be used within a NotebookProvider');
  }
  return ctx;
};
