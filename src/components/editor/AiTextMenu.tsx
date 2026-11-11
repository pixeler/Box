import React from 'react';
import { useBlockNoteEditor } from '@blocknote/react';
import { RiSparklingLine } from '@remixicon/react';

/**
 * Sends the current selection to the assistant panel, where the person picks
 * an action or writes their own. The selection is read on pointer-down, before
 * the toolbar click can collapse it.
 */
export const AiTextMenu: React.FC = () => {
  const editor = useBlockNoteEditor();
  const selectedRef = React.useRef('');

  const capture = () => {
    try {
      selectedRef.current = editor.getSelectedText().trim();
    } catch {
      selectedRef.current = '';
    }
  };

  const ask = () => {
    let text = selectedRef.current;
    if (!text) {
      try {
        text = editor.getSelectedText().trim();
      } catch {
        text = '';
      }
    }
    window.dispatchEvent(new CustomEvent('box:ask-ai', { detail: { text } }));
  };

  return (
    <button
      type="button"
      onPointerDown={capture}
      onMouseDown={(event) => event.preventDefault()}
      onClick={ask}
      className="flex h-7 items-center gap-1 rounded-md px-2 text-[11px] font-medium text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
      title="فرستادن متن انتخاب‌شده به دستیار"
      aria-label="هوش مصنوعی روی متن انتخاب‌شده"
    >
      <RiSparklingLine className="size-3.5" />
      <span>هوش مصنوعی</span>
    </button>
  );
};
