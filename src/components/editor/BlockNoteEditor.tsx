import React, { useState, useEffect, useRef } from 'react';
import { useCreateBlockNote, SuggestionMenuController, getDefaultReactSlashMenuItems, FormattingToolbar, FormattingToolbarController, getFormattingToolbarItems, type SuggestionMenuProps } from '@blocknote/react';
import { SlashMenu, type SlashItem } from './SlashMenu';
import { BlockNoteView } from '@blocknote/mantine';
import { BlockNoteSchema, defaultBlockSpecs } from '@blocknote/core';
import { faDictionary } from '@/lib/editor/faDictionary';
import { TaskRefBlock } from './TaskRefBlock';
import { TaskAddBlock, TaskListBlock } from './TaskAddBlock';
import { BookmarkBlock, isBareUrl } from './BookmarkBlock';
import { BoxViewBlock } from './BoxViewBlock';
import { BlockHoverHandles } from './BlockHoverHandles';
import { SelectionColorButton } from './EditorColorMenu';
import { AiTextMenu } from './AiTextMenu';
import { TaskPickerPanel, type TaskPickerAnchor } from './TaskPickerPanel';
import type { Tag, Task } from '@/types/models';
import { tagRepo } from '@/repositories';
import { getTagColor } from '@/components/tags/tagTheme';
import { DATA_CHANGED_EVENT } from '@/lib/ai/refresh';
import { extractMagicInsights } from '@/lib/magicLines';
import { toPersianDigits } from '@/lib/jalali';
import { RiAddLine, RiBookmarkLine, RiHashtag, RiLayoutGridLine, RiTaskLine } from '@remixicon/react';
import { ClipboardPaste, Copy, CopyPlus, FileText, Scissors, CheckSquare, Trash2 } from 'lucide-react';
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from '@/components/ui/context-menu';

// Import required BlockNote styles
import '@blocknote/mantine/style.css';

interface BlockNoteEditorProps {
  initialContent?: string;
  /** Full block JSON from a previous session; preferred over markdown when present. */
  initialContentJson?: string;
  onChange?: (markdown: string) => void;
  onChangeJson?: (json: string) => void;
  placeholder?: string;
  minHeight?: string;
  className?: string;
  editable?: boolean;
  autoFocus?: boolean;
  /** A #tag picked in the editor, so the note can attach it immediately. */
  onTagMention?: (tag: Tag) => void;
  /** Filled with a synchronous flush, so closing a note never drops the last keystrokes. */
  flushRef?: React.MutableRefObject<(() => void) | null>;
}

const schema = BlockNoteSchema.create({
  blockSpecs: {
    ...defaultBlockSpecs,
    taskRef: TaskRefBlock(),
    taskAdd: TaskAddBlock(),
    taskList: TaskListBlock(),
    bookmark: BookmarkBlock(),
    boxView: BoxViewBlock(),
  },
});

const TODAY_TOKEN = '{{today_tasks}}';
const OVERDUE_TOKEN = '{{overdue_tasks}}';
/** Left in a note body by older builds, which exported the card's loading text. */
const TASK_LEAK = 'در حال بارگذاری تسک...';
const TASK_TOKENS = new Set([TODAY_TOKEN, OVERDUE_TOKEN]);
interface TagSuggestionItem {
  id: string;
  name: string;
  description?: string;
  isNew?: boolean;
}

/** The # menu: existing tags, filtered by what follows the hash, plus creation. */
const TagSuggestionMenu: React.FC<SuggestionMenuProps<TagSuggestionItem>> = ({
  items,
  selectedIndex,
  onItemClick,
}) => {
  if (!items.length) {
    return (
      <div
        dir="rtl"
        id="bn-suggestion-menu"
        className="w-[270px] max-w-[86vw] rounded-xl border border-border/70 bg-popover p-2 shadow-xl"
      >
        <p className="px-2 py-1.5 text-[11.5px] text-muted-foreground">
          نام برچسب را بنویس تا ساخته شود
        </p>
      </div>
    );
  }

  return (
    <div
      dir="rtl"
      id="bn-suggestion-menu"
      role="listbox"
      aria-label="انتخاب برچسب"
      className="w-[270px] max-w-[86vw] overflow-hidden rounded-xl border border-border/70 bg-popover p-1 shadow-xl"
    >
      <div className="px-2 pb-0.5 pt-1.5 text-[10px] font-medium tracking-tight text-muted-foreground/75">
        برچسب‌ها
      </div>
      <div className="max-h-[264px] overflow-y-auto overscroll-contain">
        {items.map((item, index) => {
          const selected = selectedIndex === index;
          return (
            <button
              key={item.id}
              type="button"
              id={`bn-suggestion-menu-item-${index}`}
              role="option"
              aria-selected={selected}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => onItemClick?.(item)}
              className={`flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-right transition-colors ${
                selected ? 'bg-foreground/[0.07]' : 'hover:bg-foreground/[0.04]'
              }`}
            >
              {item.isNew ? (
                <RiAddLine className="size-3.5 shrink-0 text-foreground/65" />
              ) : (
                <RiHashtag className="size-3.5 shrink-0 text-foreground/45" />
              )}
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[12.5px] leading-5 text-foreground">
                  {item.name}
                </span>
                {item.description && (
                  <span className="block truncate text-[10px] leading-4 text-muted-foreground">
                    {item.description}
                  </span>
                )}
              </span>
              {item.isNew && (
                <span className="shrink-0 rounded-full bg-foreground/[0.06] px-1.5 py-0.5 text-[9.5px] text-muted-foreground">
                  جدید
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
};

/** The block's text, but only when it holds nothing but text. */
const blockPlainText = (block: { content?: unknown }): string => {
  const content = (Array.isArray(block.content) ? block.content : []) as Array<{
    type?: string;
    text?: string;
  }>;
  if (!content.length) return '';
  if (content.some((node) => node.type !== 'text')) return '';
  return content.map((node) => node.text ?? '').join('').trim();
};

/** The placeholder a block stands for, if it holds one. */
const blockToken = (block: { content?: unknown }): string | null => {
  const text = blockPlainText(block);
  if (!text) return null;
  return [...TASK_TOKENS].find((token) => text.includes(token)) ?? null;
};

interface InsertTasksOptions {
  /** Title placed above the list (grouped inserts). */
  title?: string;
  /** When set, a small inline "add task" row closes the list. */
  addDueDate?: string;
}

export const BlockNoteEditor: React.FC<BlockNoteEditorProps> = ({
  initialContent,
  initialContentJson,
  onChange,
  onChangeJson,
  placeholder,
  minHeight = '140px',
  className = '',
  editable = true,
  autoFocus = false,
  onTagMention,
  flushRef,
}) => {
  const isLoadedRef = useRef(false);
  // Content from props is applied exactly once per mounted editor: the note
  // view echoes every keystroke back as initialContent, and re-applying it
  // would rebuild the document and throw the caret to the end of the note.
  const contentAppliedRef = useRef(false);
  const lastMarkdownRef = useRef<string>(initialContent || '');
  // Latest callbacks in refs, so the change subscription survives re-renders
  // instead of being torn down (and possibly missing a keystroke) each time.
  const onChangeRef = useRef(onChange);
  const onChangeJsonRef = useRef(onChangeJson);
  onChangeRef.current = onChange;
  onChangeJsonRef.current = onChangeJson;
  // Position of the caret that opened the task submenu (null when closed).
  const [taskPickerAnchor, setTaskPickerAnchor] = useState<TaskPickerAnchor | null>(null);
  // The block a picked task list belongs to. The picker takes focus, so the
  // caret cannot be trusted by the time a task is chosen.
  const cursorBlockRef = useRef<string | null>(null);
  /** A template's task placeholders are expanded once, when the note opens. */
  const tokensHydratedRef = useRef(false);

  // Create BlockNote editor with Persian dictionary
  const editor = useCreateBlockNote(
    {
      schema,
      /**
       * Pasting a page keeps the page: its HTML carries the headings, colors,
       * links and lists. BlockNote otherwise prefers the plain-text flavor,
       * parsed as markdown, which is why pasted text arrived unstyled.
       */
      pasteHandler: ({ event, editor: pasted, defaultPasteHandler }) => {
        const html = event.clipboardData?.getData('text/html') ?? '';
        const text = event.clipboardData?.getData('text/plain') ?? '';

        // A link alone on an otherwise empty line becomes a bookmark card.
        if (!html.trim() && isBareUrl(text)) {
          try {
            const current = pasted.getTextCursorPosition().block;
            const content = (Array.isArray(current.content) ? current.content : []) as Array<{
              type?: string;
              text?: string;
            }>;
            const typed = content.map((node) => node.text ?? '').join('').trim();
            if (!typed) {
              pasted.replaceBlocks([current], [
                { type: 'bookmark', props: { url: text.trim() } },
              ]);
              return true;
            }
          } catch (err) {
            console.warn('Could not turn the pasted link into a card:', err);
          }
        }

        return defaultPasteHandler({ prioritizeMarkdownOverHTML: false });
      },
      dictionary: placeholder
        ? {
            ...faDictionary,
            placeholders: {
              ...faDictionary.placeholders,
              default: placeholder,
            },
          }
        : faDictionary,
    },
    []
  );

  /**
   * A journal template keeps `{{today_tasks}}` / `{{overdue_tasks}}` alone on a
   * line. On open each line becomes one live task list block, so checking or
   * editing a task here changes it everywhere and the template still works on
   * every next day.
   */
  const hydrateTaskTokens = async () => {
    if (tokensHydratedRef.current) return;
    tokensHydratedRef.current = true;

    // Notes written by an older build carry the task card's loading label in
    // their markdown; strip it so the text does not pile up on every save.
    [...editor.document].forEach((block) => {
      const text = blockPlainText(block);
      if (!text.includes(TASK_LEAK)) return;
      const cleaned = text.split(TASK_LEAK).join('').trim();
      try {
        if (cleaned) {
          editor.updateBlock(block, { content: [{ type: 'text', text: cleaned, styles: {} }] });
        } else {
          editor.removeBlocks([block]);
        }
      } catch (err) {
        console.error('Failed to clean a leaked task label:', err);
      }
    });

    const pending = editor.document.filter((block) => blockToken(block) !== null);
    if (!pending.length) return;

    pending.forEach((block) => {
      const scope = blockToken(block) === OVERDUE_TOKEN ? 'overdue' : 'today';
      try {
        editor.replaceBlocks([block], [{ type: 'taskList', props: { scope } }]);
      } catch (err) {
        console.error('Failed to expand a task placeholder:', err);
      }
    });
  };

  /** Paints every known #tag in the document with its own colour. */
  const colorizeHashtags = async () => {
    let all: Tag[] = [];
    try {
      all = await tagRepo.listAll();
    } catch (error) {
      console.error('Failed to load tags for colouring:', error);
      return;
    }

    const colors = new Map(
      all.map((tag) => [tag.name.toLocaleLowerCase('fa'), getTagColor(tag).dot])
    );
    const updates: Array<{ block: any; content: any[] }> = [];
    const pattern = /#([\p{L}\p{N}_\u200c-]+)/gu;

    for (const block of editor.document) {
      const content = (Array.isArray(block.content) ? block.content : []) as Array<{
        type?: string;
        text?: string;
        styles?: Record<string, unknown>;
      }>;
      if (!content.some((node) => node.type === 'text' && (node.text || '').includes('#'))) continue;

      const next: any[] = [];
      let changed = false;

      for (const node of content) {
        if (node.type !== 'text' || !node.text) {
          next.push(node);
          continue;
        }

        const text = node.text;
        let cursor = 0;
        let match: RegExpExecArray | null;
        pattern.lastIndex = 0;

        while ((match = pattern.exec(text))) {
          const color = colors.get(match[1].toLocaleLowerCase('fa'));
          if (!color) continue;

          if (match.index > cursor) {
            next.push({ ...node, text: text.slice(cursor, match.index) });
          }
          next.push({
            type: 'text',
            text: match[0],
            styles: { ...(node.styles || {}), textColor: color },
          });
          cursor = match.index + match[0].length;
          changed = true;
        }

        if (!changed || cursor === 0) {
          next.push(node);
          continue;
        }
        if (cursor < text.length) next.push({ ...node, text: text.slice(cursor) });
      }

      if (changed) updates.push({ block, content: next });
    }

    for (const { block, content } of updates) {
      try {
        editor.updateBlock(block, { content });
      } catch (error) {
        console.error('Failed to colour a hashtag:', error);
      }
    }
  };

  // Load initial content (JSON blocks first, then markdown) once editor is ready
  useEffect(() => {
    if (!editor) return;
    if (contentAppliedRef.current) {
      // A later document only loads into an editor that is still blank, so live
      // typing is never interrupted by a stale copy of the note.
      const incoming = (initialContent || '').trim() || (initialContentJson || '').trim();
      const hasText = editor.document.some(
        (block) => blockPlainText(block).trim().length > 0
      );
      if (hasText || !incoming) return;
    }

    let loaded = false;
    if (initialContentJson) {
      try {
        const blocks = JSON.parse(initialContentJson);
        if (Array.isArray(blocks) && blocks.length > 0) {
          editor.replaceBlocks(editor.document, blocks);
          lastMarkdownRef.current = initialContent || '';
          isLoadedRef.current = true;
          loaded = true;
        }
      } catch (err) {
        console.warn('BlockNote failed to parse stored blocks, falling back to markdown:', err);
      }
    }

    if (!loaded && initialContent && initialContent.trim()) {
      try {
        const blocks = editor.tryParseMarkdownToBlocks(initialContent);
        if (blocks && blocks.length > 0) {
          editor.replaceBlocks(editor.document, blocks);
          lastMarkdownRef.current = initialContent;
          isLoadedRef.current = true;
          loaded = true;
        }
      } catch (err) {
        console.warn('BlockNote failed to parse initial markdown, fallback to plain text:', err);
      }
    }

    if (!loaded && (!initialContent || !initialContent.trim()) && !initialContentJson) {
      try {
        editor.replaceBlocks(editor.document, [{ type: 'paragraph' }]);
        lastMarkdownRef.current = '';
        isLoadedRef.current = true;
      } catch (err) {
        console.warn('BlockNote failed to reset to empty paragraph:', err);
      }
    }

    contentAppliedRef.current = true;
    void (async () => {
      if (isLoadedRef.current) await hydrateTaskTokens();
      await colorizeHashtags();
    })();

    if (autoFocus) {
      setTimeout(() => {
        editor.focus();
      }, 60);
    }
  }, [editor, initialContent, initialContentJson, autoFocus]);

  // A tag colour can change from its preview; repaint open notes too.
  useEffect(() => {
    const refresh = () => {
      if (editor.domElement?.contains(document.activeElement)) return;
      void colorizeHashtags();
    };
    window.addEventListener(DATA_CHANGED_EVENT, refresh);
    return () => window.removeEventListener(DATA_CHANGED_EVENT, refresh);
  }, [editor]);

  // Track editor changes; serialization (markdown + JSON) is debounced so it
  // never runs synchronously on every keystroke. flushRef lets the parent
  // flush the last pending text before it closes the note.
  useEffect(() => {
    if (!editor) return;
    let timer: number | null = null;
    let pendingDoc: typeof editor.document | null = null;

    const flush = () => {
      if (timer !== null) {
        window.clearTimeout(timer);
        timer = null;
      }
      if (!pendingDoc) return;
      const doc = pendingDoc;
      pendingDoc = null;

      try {
        onChangeJsonRef.current?.(JSON.stringify(doc));
      } catch (err) {
        console.error('Failed to serialize note blocks:', err);
      }

      const notify = onChangeRef.current;
      if (!notify) return;
      try {
        const markdown = editor.blocksToMarkdownLossy(doc);
        if (markdown !== lastMarkdownRef.current) {
          lastMarkdownRef.current = markdown;
          notify(markdown);
        }
      } catch (err) {
        console.error('Failed to convert BlockNote blocks to markdown:', err);
      }
    };

    if (flushRef) flushRef.current = flush;

    const unsubscribe = editor.onChange((ed) => {
      isLoadedRef.current = true;
      pendingDoc = ed.document;
      if (timer !== null) window.clearTimeout(timer);
      timer = window.setTimeout(flush, 300);
    });

    return () => {
      unsubscribe();
      if (flushRef && flushRef.current === flush) flushRef.current = null;
      if (timer !== null) window.clearTimeout(timer);
    };
  }, [editor, flushRef]);

  // Update editable state
  useEffect(() => {
    if (editor) {
      editor.isEditable = editable;
    }
  }, [editor, editable]);

  // Reactive theme detection for BlockNote (dark vs light)
  const [isDark, setIsDark] = useState(() =>
    typeof document !== 'undefined' ? document.documentElement.classList.contains('dark') : false
  );

  useEffect(() => {
    if (typeof MutationObserver === 'undefined') return;
    const observer = new MutationObserver(() => {
      setIsDark(document.documentElement.classList.contains('dark'));
    });
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class', 'data-theme'],
    });
    return () => observer.disconnect();
  }, []);

  const isBlockEmpty = (block: { content?: unknown }) => {
    const content = (Array.isArray(block.content) ? block.content : []) as Array<{
      type?: string;
      text?: string;
    }>;
    return content.every((node) => node.type !== 'text' || !(node.text || '').trim());
  };

  /**
   * Opens the task submenu just under the caret that opened the slash menu.
   * Runs after BlockNote removes the "/query" text, so the caret is already in place.
   */
  const openTaskPicker = () => {
    let anchor: TaskPickerAnchor | null = null;
    try {
      cursorBlockRef.current = editor.getTextCursorPosition().block.id;
      const view = editor.prosemirrorView;
      const coords = view.coordsAtPos(view.state.selection.from);
      anchor = { top: coords.top, bottom: coords.bottom, left: coords.left, right: coords.right };
    } catch (err) {
      console.warn('Could not read the caret position for the task menu:', err);
    }

    if (!anchor) {
      const rect = editor.domElement?.getBoundingClientRect();
      if (!rect) return;
      anchor = { top: rect.top + 24, bottom: rect.top + 24, left: rect.right, right: rect.right };
    }

    setTaskPickerAnchor(anchor);
  };

  /** Closes the task submenu, handing focus back to the note unless the click went elsewhere. */
  const closeTaskPicker = () => {
    const active = document.activeElement as HTMLElement | null;
    const focusWasInPicker =
      !active || active === document.body || !!active.closest?.('[data-task-picker]');
    setTaskPickerAnchor(null);
    if (focusWasInPicker) editor.focus();
  };

  /** Tags offered after #, filtered by the name or description. */
  const getTagItems = async (query: string): Promise<TagSuggestionItem[]> => {
    let all: Tag[] = [];
    try {
      all = await tagRepo.listAll();
    } catch (error) {
      console.error('Failed to load tags for the # menu:', error);
    }

    const q = query.trim().replace(/^#/, '').toLocaleLowerCase('fa');
    const candidate = query.trim().replace(/^#/, '').split(/\s+/)[0] || '';
    const candidateKey = candidate.toLocaleLowerCase('fa');
    const matches: TagSuggestionItem[] = all
      .filter(
        (tag) =>
          !q ||
          tag.name.toLocaleLowerCase('fa').includes(q) ||
          (tag.description || '').toLocaleLowerCase('fa').includes(q)
      )
      .sort(
        (a, b) =>
          Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)) ||
          a.name.localeCompare(b.name, 'fa')
      )
      .slice(0, 8)
      .map((tag) => ({
        id: tag.id,
        name: tag.name,
        description: tag.description,
        isNew: false,
      }));

    if (candidate && !all.some((tag) => tag.name.toLocaleLowerCase('fa') === candidateKey)) {
      matches.unshift({ id: `new-${candidateKey}`, name: candidate, isNew: true });
    }
    return matches;
  };

  const insertTagMention = async (item: TagSuggestionItem) => {
    const name = item.name.trim().replace(/^#/, '').trim();
    if (!name) return;

    let tag: Tag | null = null;
    try {
      tag = await tagRepo.getOrCreate(name, 'inline');
    } catch (error) {
      console.error('Failed to create the typed tag:', error);
    }

    // clearQuery() has already removed the typed # and query; insert the real
    // hashtag at the caret with the tag's colour, then attach it immediately.
    editor.insertInlineContent([
      {
        type: 'text',
        text: `#${name} `,
        styles: tag ? { textColor: getTagColor(tag).dot } : {},
      },
    ]);
    if (tag) onTagMention?.(tag);
  };

  /** The block a task list belongs to, found again after the picker took focus. */
  const cursorBlockForInsert = () => {
    const remembered = cursorBlockRef.current ? editor.getBlock(cursorBlockRef.current) : undefined;
    return remembered ?? editor.document[editor.document.length - 1];
  };

  /**
   * Inserts the picked tasks as live task blocks, keeping the note tidy:
   * a single task, or a whole group (today, tomorrow, overdue, later) under
   * its own title, optionally closed by an inline "add task" row.
   */
  const insertTaskBlocks = (tasks: Task[], options: InsertTasksOptions = {}) => {
    if (!tasks.length) return;
    setTaskPickerAnchor(null);

    const { title, addDueDate } = options;
    const addRow = addDueDate !== undefined;

    try {
      const currentBlock = cursorBlockForInsert();
      const emptyLine = isBlockEmpty(currentBlock);
      const taskBlocks = [
        ...(title
          ? [{ type: 'heading' as const, props: { level: 3 as const }, content: title }]
          : []),
        ...tasks.map((task) => ({ type: 'taskRef' as const, props: { taskId: task.id } })),
        ...(addRow
          ? [{ type: 'taskAdd' as const, props: { dueDate: addDueDate ?? '' } }]
          : []),
      ];
      // Task blocks hold no text, so typing continues in a paragraph: either the
      // add row or the empty line we insert before plays that role.
      const needsTrailingLine = !emptyLine && !addRow;
      const inserted = editor.insertBlocks(
        needsTrailingLine ? [...taskBlocks, { type: 'paragraph' as const }] : taskBlocks,
        currentBlock,
        emptyLine ? 'before' : 'after'
      );
      const trailing = inserted?.[inserted.length - 1];
      if (needsTrailingLine && trailing) {
        editor.setTextCursorPosition(trailing, 'end');
      }
    } catch (err) {
      console.error('Failed to insert the task blocks:', err);
    }

    editor.focus();
  };

  /** Starts a brand new task list: a title the user names, closed by an add row. */
  const insertTaskList = () => {
    setTaskPickerAnchor(null);

    try {
      const currentBlock = cursorBlockForInsert();
      const emptyLine = isBlockEmpty(currentBlock);
      const inserted = editor.insertBlocks(
        [
          { type: 'heading' as const, props: { level: 3 as const } },
          { type: 'taskAdd' as const, props: { dueDate: '' } },
        ],
        currentBlock,
        emptyLine ? 'before' : 'after'
      );
      if (inserted?.[0]) {
        editor.setTextCursorPosition(inserted[0], 'end');
      }
    } catch (err) {
      console.error('Failed to insert a new task list:', err);
    }

    editor.focus();
  };

  /** Slash menu: a live task list block, the same one the journal template uses. */
  const insertTaskListBlock = (scope: 'today' | 'overdue') => {
    setTaskPickerAnchor(null);

    try {
      const currentBlock = cursorBlockForInsert();
      const emptyLine = isBlockEmpty(currentBlock);
      editor.insertBlocks(
        [{ type: 'taskList' as const, props: { scope } }],
        currentBlock,
        emptyLine ? 'before' : 'after'
      );
    } catch (err) {
      console.error('Failed to insert the task list block:', err);
    }

    editor.focus();
  };

  /** Live embedded Box / View block (/view). */
  const insertBoxViewBlock = () => {
    try {
      const currentBlock = editor.getTextCursorPosition().block;
      const emptyLine = isBlockEmpty(currentBlock);
      editor.insertBlocks(
        [{ type: 'boxView' as const, props: { boxId: '', layout: 'list' } }],
        currentBlock,
        emptyLine ? 'before' : 'after'
      );
    } catch (err) {
      console.error('Failed to insert a boxView block:', err);
    }
  };

  /** An empty bookmark block, ready for a link to be dropped into it. */
  const insertBookmarkBlock = () => {
    try {
      const currentBlock = editor.getTextCursorPosition().block;
      const emptyLine = isBlockEmpty(currentBlock);
      editor.insertBlocks(
        [{ type: 'bookmark' as const, props: { url: '' } }],
        currentBlock,
        emptyLine ? 'before' : 'after'
      );
    } catch (err) {
      console.error('Failed to insert a bookmark block:', err);
    }
  };

  /**
   * The slash menu: every default block, plus the task list block and one "تسک"
   * row that opens the task submenu. Tasks themselves live in that submenu
   * instead of cluttering this list.
   */
  const getSlashItems = async (query: string): Promise<SlashItem[]> => {
    const q = query.trim().toLowerCase();
    const matches = (text?: string) => !q || (text || '').toLowerCase().includes(q);

    const defaults: SlashItem[] = (getDefaultReactSlashMenuItems(editor) as SlashItem[]).filter(
      (item) => matches(item.title) || matches(item.subtext) || item.aliases?.some(matches)
    );

    const extras: SlashItem[] = [];

    const taskAliases = ['کار', 'کارها', 'تسک', 'تسک‌ها', 'تسکها', 'task', 'tasks', 'todo', 'ارجاع'];
    if (taskAliases.some(matches)) {
      extras.push({
        title: 'کار',
        subtext: 'انتخاب از لیست کارها',
        aliases: taskAliases,
        group: 'کار',
        kind: 'task',
        shortcut: '@',
        icon: <RiTaskLine className="size-4" />,
        onItemClick: openTaskPicker,
      });
    }

    // A whole list of today's (or overdue) tasks as one block.
    const todayListAliases = ['لیست کار', 'لیست', 'کارهای امروز', 'لیست تسک', 'تسک‌های امروز', 'task list', 'today'];
    const overdueListAliases = ['کار عقب‌افتاده', 'تسک عقب‌افتاده', 'عقب‌افتاده', 'overdue'];

    if (todayListAliases.some(matches)) {
      extras.push({
        title: 'لیست کار امروز',
        subtext: 'کارهای امروز، با افزودن کار',
        aliases: todayListAliases,
        group: 'کار',
        kind: 'task',
        icon: <RiTaskLine className="size-4" />,
        onItemClick: () => insertTaskListBlock('today'),
      });
    }
    if (overdueListAliases.some(matches)) {
      extras.push({
        title: 'لیست کارهای عقب‌افتاده',
        subtext: 'کارهایی که موعدشان گذشته',
        aliases: overdueListAliases,
        group: 'کار',
        kind: 'task',
        icon: <RiTaskLine className="size-4" />,
        onItemClick: () => insertTaskListBlock('overdue'),
      });
    }

    const viewAliases = ['ویو', 'باکس', 'view', 'box', 'فیلتر', 'لیست زنده'];
    if (viewAliases.some(matches)) {
      extras.push({
        title: 'ویو زنده باکس',
        subtext: 'درج زنده کارها و یادداشت‌های یک باکس (/view)',
        aliases: viewAliases,
        group: 'کار',
        kind: 'task',
        icon: <RiLayoutGridLine className="size-4" />,
        onItemClick: insertBoxViewBlock,
      });
    }

    const bookmarkAliases = ['بوکمارک', 'بوک‌مارک', 'bookmark', 'لینک', 'link', 'url', 'سایت'];
    if (bookmarkAliases.some(matches)) {
      extras.push({
        title: 'بوکمارک',
        subtext: 'کارت لینک سایت',
        aliases: bookmarkAliases,
        group: 'لینک',
        kind: 'bookmark',
        icon: <RiBookmarkLine className="size-4" />,
        onItemClick: insertBookmarkBlock,
      });
    }

    // Guard against duplicated titles (e.g. an alias matching several defaults),
    // so the menu never lists the same row twice.
    const seen = new Set<string>();
    return [...defaults, ...extras].filter((item) => {
      const key = item.title.trim();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  };

  const [hasSelection, setHasSelection] = useState(false);

  const magicSummary = React.useMemo(
    () => extractMagicInsights(initialContent || ''),
    [initialContent]
  );

  const captureSelection = () => {
    const tiptap = editor._tiptapEditor;
    const empty = tiptap ? tiptap.state.selection.empty : !editor.getSelectedText();
    setHasSelection(!empty);
  };

  const handleCopy = async () => {
    const selected = editor.getSelectedText();
    editor.focus();
    const ok = typeof document.execCommand === 'function' && document.execCommand('copy');
    if (!ok && selected) {
      await navigator.clipboard.writeText(selected).catch(() => undefined);
    }
  };

  const handleCut = async () => {
    if (!editable) return;
    const selected = editor.getSelectedText();
    editor.focus();
    const ok = typeof document.execCommand === 'function' && document.execCommand('cut');
    if (!ok && selected) {
      await navigator.clipboard.writeText(selected).catch(() => undefined);
      editor._tiptapEditor?.commands.deleteSelection();
    }
  };

  const handlePaste = async (plain = false) => {
    if (!editable) return;
    editor.focus();
    try {
      if (!plain && navigator.clipboard.read) {
        const items = await navigator.clipboard.read();
        for (const item of items) {
          if (item.types.includes('text/html')) {
            const html = await (await item.getType('text/html')).text();
            if (html) {
              editor.pasteHTML(html);
              return;
            }
          }
        }
      }
      const text = await navigator.clipboard.readText();
      if (text) {
        if (plain) {
          editor._tiptapEditor?.view.pasteText(text);
        } else {
          editor.pasteText(text);
        }
      }
    } catch {
      document.execCommand?.('paste');
    }
  };

  const handleSelectAll = () => {
    editor.focus();
    editor._tiptapEditor?.commands.selectAll();
  };

  const handleDuplicateBlock = () => {
    if (!editable) return;
    editor.focus();
    const pos = editor.getTextCursorPosition();
    if (!pos?.block) return;
    editor.insertBlocks(
      [{ type: pos.block.type as never, props: pos.block.props as never, content: pos.block.content as never }],
      pos.block,
      'after'
    );
  };

  const handleDeleteBlock = () => {
    if (!editable) return;
    editor.focus();
    const pos = editor.getTextCursorPosition();
    if (!pos?.block) return;
    editor.removeBlocks([pos.block]);
  };

  return (
    <div
      dir="rtl"
      className={`blocknote-editor-wrapper text-right ${className}`}
      style={{ minHeight }}
    >
      {(magicSummary.insights.length > 0 || magicSummary.budgetTotal !== null) && (
        <div
          dir="rtl"
          className="mb-2 flex flex-wrap items-center gap-1.5 rounded-xl border border-primary/20 bg-primary/[0.05] px-2.5 py-1.5 text-[11px]"
        >
          <span className="font-semibold text-primary">✨ محاسبات هوشمند:</span>
          {magicSummary.budgetTotal !== null && (
            <span className="rounded-md bg-card px-2 py-0.5 font-semibold tabular-nums text-foreground shadow-2xs">
              جمع کل:{' '}
              {toPersianDigits(magicSummary.budgetTotal.toLocaleString('en-US'))}
            </span>
          )}
          {magicSummary.insights.map((ins) => (
            <span
              key={ins.id}
              className="rounded-md bg-card px-2 py-0.5 tabular-nums text-foreground/90 shadow-2xs"
            >
              <span className="text-muted-foreground">{ins.label} = </span>
              <span className="font-semibold text-primary">{ins.value}</span>
            </span>
          ))}
        </div>
      )}
      <ContextMenu>
        <ContextMenuTrigger asChild>
          <div onContextMenu={captureSelection}>
            <BlockNoteView
              editor={editor}
              theme={isDark ? 'dark' : 'light'}
              slashMenu={false}
              formattingToolbar={false}
              className="w-full text-right"
            >
              <SuggestionMenuController
                triggerCharacter="/"
                getItems={getSlashItems}
                suggestionMenuComponent={SlashMenu}
              />
              <SuggestionMenuController
                triggerCharacter="#"
                getItems={getTagItems}
                suggestionMenuComponent={TagSuggestionMenu}
                onItemClick={insertTagMention}
              />
              <FormattingToolbarController
                formattingToolbar={() => (
                  <FormattingToolbar>
                    {getFormattingToolbarItems().filter((item) => item.key !== 'colorStyleButton')}
                    <SelectionColorButton />
                    <AiTextMenu />
                  </FormattingToolbar>
                )}
              />
              <BlockHoverHandles />
            </BlockNoteView>
          </div>
        </ContextMenuTrigger>
        <ContextMenuContent
          className="w-52"
          onCloseAutoFocus={(event) => event.preventDefault()}
        >
          {editable && (
            <ContextMenuItem disabled={!hasSelection} onSelect={() => void handleCut()}>
              <Scissors className="size-3.5 text-muted-foreground" />
              <span>برش</span>
              <span className="ms-auto text-[10.5px] text-muted-foreground" dir="ltr">Ctrl+X</span>
            </ContextMenuItem>
          )}
          <ContextMenuItem disabled={!hasSelection} onSelect={() => void handleCopy()}>
            <Copy className="size-3.5 text-muted-foreground" />
            <span>کپی</span>
            <span className="ms-auto text-[10.5px] text-muted-foreground" dir="ltr">Ctrl+C</span>
          </ContextMenuItem>
          {editable && (
            <>
              <ContextMenuItem onSelect={() => void handlePaste(false)}>
                <ClipboardPaste className="size-3.5 text-muted-foreground" />
                <span>جایگذاری</span>
                <span className="ms-auto text-[10.5px] text-muted-foreground" dir="ltr">Ctrl+V</span>
              </ContextMenuItem>
              <ContextMenuItem onSelect={() => void handlePaste(true)}>
                <FileText className="size-3.5 text-muted-foreground" />
                <span>جایگذاری بدون قالب‌بندی</span>
              </ContextMenuItem>
            </>
          )}
          <ContextMenuSeparator />
          <ContextMenuItem onSelect={handleSelectAll}>
            <CheckSquare className="size-3.5 text-muted-foreground" />
            <span>انتخاب همه</span>
            <span className="ms-auto text-[10.5px] text-muted-foreground" dir="ltr">Ctrl+A</span>
          </ContextMenuItem>
          {editable && (
            <>
              <ContextMenuSeparator />
              <ContextMenuItem onSelect={handleDuplicateBlock}>
                <CopyPlus className="size-3.5 text-muted-foreground" />
                <span>تکرار این بلوک</span>
              </ContextMenuItem>
              <ContextMenuItem variant="destructive" onSelect={handleDeleteBlock}>
                <Trash2 className="size-3.5" />
                <span>حذف این بلوک</span>
              </ContextMenuItem>
            </>
          )}
        </ContextMenuContent>
      </ContextMenu>

      {taskPickerAnchor && (
        <TaskPickerPanel
          anchor={taskPickerAnchor}
          onSelectTasks={insertTaskBlocks}
          onCreateList={insertTaskList}
          onClose={closeTaskPicker}
        />
      )}
    </div>
  );
};
