import React, { useMemo, useState } from 'react';
import type { Box, Tag } from '@/types/models';
import { getTagColor } from '@/components/tags/tagTheme';
import { cn } from '@/lib/utils';
import {
  RiCheckLine,
  RiFolderLine,
  RiHashtag,
  RiSearchLine,
} from '@remixicon/react';

export interface TreePickerProps {
  boxes: Box[];
  tags: Tag[];
  selectedBoxId?: string | null;
  selectedTagIds?: string[];
  onSelectBox: (boxId: string | null) => void;
  onToggleTag: (tagId: string) => void;
}

/**
 * Hierarchical Tree Picker for Boxes (with nested sub-boxes) + Tags.
 * Designed for Persian RTL users so they can assign any box/sub-box/tag without switching keyboards.
 */
export const TreePicker: React.FC<TreePickerProps> = ({
  boxes,
  tags,
  selectedBoxId,
  selectedTagIds = [],
  onSelectBox,
  onToggleTag,
}) => {
  const [query, setQuery] = useState('');
  const q = query.trim().toLocaleLowerCase('fa');

  const childrenByParent = useMemo(() => {
    const map = new Map<string | null, Box[]>();
    for (const b of boxes) {
      const key = b.parent_id ?? null;
      const list = map.get(key) ?? [];
      list.push(b);
      map.set(key, list);
    }
    return map;
  }, [boxes]);

  const filteredTags = useMemo(
    () => (q ? tags.filter((t) => t.name.toLocaleLowerCase('fa').includes(q)) : tags),
    [tags, q]
  );

  const renderBoxBranch = (parentId: string | null, depth: number): React.ReactNode => {
    const nodes = childrenByParent.get(parentId) ?? [];
    return nodes.map((box) => {
      const matches = !q || box.title.toLocaleLowerCase('fa').includes(q);
      const children = renderBoxBranch(box.id, depth + 1);
      if (!matches && !children) return null;
      const active = selectedBoxId === box.id;
      return (
        <React.Fragment key={box.id}>
          <button
            type="button"
            onClick={() => onSelectBox(active ? null : box.id)}
            style={{ paddingInlineStart: `${8 + depth * 14}px` }}
            className={cn(
              'flex w-full items-center gap-2 rounded-lg py-1.5 pe-2 text-right text-[12px] transition-colors cursor-pointer',
              active
                ? 'bg-secondary font-semibold text-foreground'
                : 'text-muted-foreground hover:bg-secondary/50 hover:text-foreground'
            )}
          >
            <RiFolderLine className="size-3.5 shrink-0 opacity-80" />
            <span className="min-w-0 flex-1 truncate">{box.title}</span>
            {active && <RiCheckLine className="size-3.5 shrink-0 text-foreground" />}
          </button>
          {children}
        </React.Fragment>
      );
    });
  };

  return (
    <div dir="rtl" className="w-64 space-y-2 p-2 text-right">
      <div className="flex items-center gap-1.5 rounded-lg border border-border/70 bg-background/80 px-2 py-1">
        <RiSearchLine className="size-3.5 shrink-0 text-muted-foreground" />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="جستجوی باکس یا برچسب..."
          className="min-w-0 flex-1 bg-transparent text-[12px] text-foreground outline-none placeholder:text-muted-foreground/70"
        />
      </div>

      <div className="max-h-64 space-y-2.5 overflow-y-auto">
        <div className="space-y-0.5">
          <div className="px-2 text-[10.5px] font-semibold text-muted-foreground">باکس‌ها</div>
          {boxes.length === 0 ? (
            <div className="px-2 py-1 text-[11px] text-muted-foreground">باکسی ساخته نشده</div>
          ) : (
            renderBoxBranch(null, 0)
          )}
        </div>

        <div className="space-y-0.5 border-t border-border/50 pt-2">
          <div className="px-2 text-[10.5px] font-semibold text-muted-foreground">برچسب‌ها</div>
          {filteredTags.length === 0 ? (
            <div className="px-2 py-1 text-[11px] text-muted-foreground">برچسبی یافت نشد</div>
          ) : (
            filteredTags.map((tag) => {
              const active = selectedTagIds.includes(tag.id);
              const c = getTagColor(tag);
              return (
                <button
                  key={tag.id}
                  type="button"
                  onClick={() => onToggleTag(tag.id)}
                  className={cn(
                    'flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-right text-[12px] transition-colors cursor-pointer',
                    active
                      ? 'bg-secondary font-semibold text-foreground'
                      : 'text-muted-foreground hover:bg-secondary/50 hover:text-foreground'
                  )}
                >
                  <RiHashtag className={cn('size-3.5 shrink-0', c.text)} />
                  <span className="min-w-0 flex-1 truncate">{tag.name}</span>
                  {active && <RiCheckLine className="size-3.5 shrink-0 text-foreground" />}
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
