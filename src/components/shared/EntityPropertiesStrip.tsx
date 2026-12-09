import React, { useMemo, useState } from 'react';
import type { Box, Note, Tag } from '@/types/models';
import { getTodayJalaliKey, addJalaliDays, toPersianDigits } from '@/lib/jalali';
import { getTagColor } from '@/components/tags/tagTheme';
import { cn } from '@/lib/utils';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import {
  RiAddLine,
  RiAlarmLine,
  RiCalendarLine,
  RiCloseLine,
  RiFileTextLine,
  RiFlagLine,
  RiFolderLine,
  RiHashtag,
  RiImageLine,
  RiMapPinLine,
  RiPaletteLine,
  RiTimeLine,
} from '@remixicon/react';

export type PropertyEntityType = 'task' | 'note' | 'event' | 'link';

export interface EntityPropertiesValue {
  dueDate?: string;
  dueTime?: string;
  durationMinutes?: number;
  priority?: 1 | 2 | 3;
  reminder?: string | null;
  boxId?: string | null;
  tagIds?: string[];
  location?: string;
  linkedNoteId?: string | null;
  hasCover?: boolean;
  hasBackground?: boolean;
}

export interface EntityPropertiesStripProps {
  entityType: PropertyEntityType;
  value: EntityPropertiesValue;
  boxes: Box[];
  tags: Tag[];
  notes?: Note[];
  onChange: (patch: Partial<EntityPropertiesValue>) => void;
  onOpenCoverPicker?: () => void;
  onOpenBackgroundPicker?: () => void;
  className?: string;
}

type PropKey =
  | 'dueDate'
  | 'dueTime'
  | 'duration'
  | 'priority'
  | 'reminder'
  | 'box'
  | 'tags'
  | 'location'
  | 'linkedNote'
  | 'cover'
  | 'background';

const ENTITY_ALLOWED_PROPS: Record<PropertyEntityType, PropKey[]> = {
  task: ['dueDate', 'dueTime', 'duration', 'priority', 'reminder', 'box', 'tags', 'location', 'linkedNote'],
  note: ['tags', 'box', 'dueDate', 'cover', 'background'],
  event: ['dueDate', 'dueTime', 'duration', 'reminder', 'location', 'box', 'tags', 'linkedNote'],
  link: ['reminder', 'dueDate', 'box', 'tags', 'linkedNote'],
};

const PROP_META: Record<PropKey, { label: string; icon: React.ElementType }> = {
  dueDate: { label: 'تاریخ / روز', icon: RiCalendarLine },
  dueTime: { label: 'ساعت', icon: RiTimeLine },
  duration: { label: 'مدت زمان', icon: RiTimeLine },
  priority: { label: 'اولویت', icon: RiFlagLine },
  reminder: { label: 'یادآور', icon: RiAlarmLine },
  box: { label: 'باکس', icon: RiFolderLine },
  tags: { label: 'برچسب', icon: RiHashtag },
  location: { label: 'مکان', icon: RiMapPinLine },
  linkedNote: { label: 'یادداشت مرتبط', icon: RiFileTextLine },
  cover: { label: 'کاور', icon: RiImageLine },
  background: { label: 'پس‌زمینه', icon: RiPaletteLine },
};

const PRIORITY_LABELS: Record<1 | 2 | 3, { label: string; cls: string }> = {
  1: { label: 'عادی (!)', cls: 'bg-sky-500/12 text-sky-600 dark:text-sky-400' },
  2: { label: 'مهم (!!)', cls: 'bg-amber-500/12 text-amber-600 dark:text-amber-400' },
  3: { label: 'فوری (!!!)', cls: 'bg-rose-500/12 text-rose-600 dark:text-rose-400' },
};

/**
 * Unified Woday-style inline `+` Properties Strip for Notes, Tasks, Events & Saved Links.
 * Shows only populated properties as compact pills; unpopulated properties stay under `+`.
 */
export const EntityPropertiesStrip: React.FC<EntityPropertiesStripProps> = ({
  entityType,
  value,
  boxes,
  tags,
  notes = [],
  onChange,
  onOpenCoverPicker,
  onOpenBackgroundPicker,
  className,
}) => {
  const [plusOpen, setPlusOpen] = useState(false);
  const [activeEditor, setActiveEditor] = useState<PropKey | null>(null);
  const [locationDraft, setLocationDraft] = useState(value.location ?? '');
  const [timeDraft, setTimeDraft] = useState(value.dueTime ?? '');

  const allowed = ENTITY_ALLOWED_PROPS[entityType];
  const today = getTodayJalaliKey();
  const tomorrow = addJalaliDays(today, 1);

  const selectedBox = useMemo(
    () => (value.boxId ? boxes.find((b) => b.id === value.boxId) ?? null : null),
    [boxes, value.boxId]
  );

  const selectedTags = useMemo(
    () => (value.tagIds ?? []).map((id) => tags.find((t) => t.id === id)).filter(Boolean) as Tag[],
    [tags, value.tagIds]
  );

  const linkedNote = useMemo(
    () => (value.linkedNoteId ? notes.find((n) => n.id === value.linkedNoteId) ?? null : null),
    [notes, value.linkedNoteId]
  );

  const isPopulated = (key: PropKey): boolean => {
    switch (key) {
      case 'dueDate':
        return Boolean(value.dueDate);
      case 'dueTime':
        return Boolean(value.dueTime);
      case 'duration':
        return Boolean(value.durationMinutes);
      case 'priority':
        return Boolean(value.priority);
      case 'reminder':
        return Boolean(value.reminder);
      case 'box':
        return Boolean(value.boxId);
      case 'tags':
        return Boolean(value.tagIds && value.tagIds.length > 0);
      case 'location':
        return Boolean(value.location);
      case 'linkedNote':
        return Boolean(value.linkedNoteId);
      case 'cover':
        return Boolean(value.hasCover);
      case 'background':
        return Boolean(value.hasBackground);
    }
  };

  const unpopulatedProps = allowed.filter((k) => !isPopulated(k));

  const pillCls =
    'inline-flex items-center gap-1 rounded-full border border-border/65 bg-secondary/45 px-2.5 py-0.5 text-[11.5px] text-foreground transition-colors hover:bg-secondary cursor-pointer';

  const renderInlineEditor = (key: PropKey) => {
    if (key === 'dueDate') {
      return (
        <div className="space-y-1.5 p-2 text-right">
          <div className="text-[11px] font-semibold text-muted-foreground">انتخاب روز</div>
          <div className="flex flex-wrap gap-1">
            <button
              type="button"
              onClick={() => {
                onChange({ dueDate: today });
                setActiveEditor(null);
              }}
              className="rounded-md bg-secondary px-2 py-1 text-[11.5px] hover:bg-secondary/80 cursor-pointer"
            >
              امروز
            </button>
            <button
              type="button"
              onClick={() => {
                onChange({ dueDate: tomorrow });
                setActiveEditor(null);
              }}
              className="rounded-md bg-secondary px-2 py-1 text-[11.5px] hover:bg-secondary/80 cursor-pointer"
            >
              فردا
            </button>
            <button
              type="button"
              onClick={() => {
                onChange({ dueDate: addJalaliDays(today, 7) });
                setActiveEditor(null);
              }}
              className="rounded-md bg-secondary px-2 py-1 text-[11.5px] hover:bg-secondary/80 cursor-pointer"
            >
              هفته بعد
            </button>
            {value.dueDate && (
              <button
                type="button"
                onClick={() => {
                  onChange({ dueDate: undefined });
                  setActiveEditor(null);
                }}
                className="rounded-md bg-destructive/10 px-2 py-1 text-[11.5px] text-destructive cursor-pointer"
              >
                حذف
              </button>
            )}
          </div>
        </div>
      );
    }

    if (key === 'dueTime') {
      return (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            onChange({ dueTime: timeDraft.trim() || undefined });
            setActiveEditor(null);
          }}
          className="space-y-2 p-2 text-right"
        >
          <div className="text-[11px] font-semibold text-muted-foreground">ساعت (مثلاً ۱۰:۳۰)</div>
          <div className="flex gap-1.5">
            <input
              type="time"
              value={timeDraft}
              onChange={(e) => setTimeDraft(e.target.value)}
              className="h-8 flex-1 rounded-md border border-border bg-background px-2 text-[12px]"
            />
            <button
              type="submit"
              className="rounded-md bg-foreground px-2.5 text-[11.5px] font-medium text-background cursor-pointer"
            >
              ثبت
            </button>
          </div>
        </form>
      );
    }

    if (key === 'duration') {
      return (
        <div className="space-y-1.5 p-2 text-right">
          <div className="text-[11px] font-semibold text-muted-foreground">مدت زمان</div>
          <div className="flex flex-wrap gap-1">
            {[15, 30, 45, 60, 90, 120].map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => {
                  onChange({ durationMinutes: m });
                  setActiveEditor(null);
                }}
                className={cn(
                  'rounded-md px-2 py-1 text-[11.5px] cursor-pointer',
                  value.durationMinutes === m
                    ? 'bg-foreground text-background'
                    : 'bg-secondary text-foreground hover:bg-secondary/80'
                )}
              >
                {toPersianDigits(m)} دقیقه
              </button>
            ))}
          </div>
        </div>
      );
    }

    if (key === 'priority') {
      return (
        <div className="space-y-1 p-2 text-right">
          <div className="text-[11px] font-semibold text-muted-foreground">اولویت</div>
          <div className="flex flex-wrap gap-1">
            {([3, 2, 1] as const).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => {
                  onChange({ priority: p });
                  setActiveEditor(null);
                }}
                className={cn(
                  'rounded-md px-2.5 py-1 text-[11.5px] font-medium cursor-pointer',
                  PRIORITY_LABELS[p].cls
                )}
              >
                {PRIORITY_LABELS[p].label}
              </button>
            ))}
            {value.priority && (
              <button
                type="button"
                onClick={() => {
                  onChange({ priority: undefined });
                  setActiveEditor(null);
                }}
                className="rounded-md bg-secondary px-2 py-1 text-[11px] text-muted-foreground cursor-pointer"
              >
                بدون اولویت
              </button>
            )}
          </div>
        </div>
      );
    }

    if (key === 'reminder') {
      return (
        <div className="space-y-1.5 p-2 text-right">
          <div className="text-[11px] font-semibold text-muted-foreground">یادآور سریع</div>
          <div className="flex flex-wrap gap-1">
            {[
              { label: 'امروز ۱۸:۰۰', val: `${today} 18:00` },
              { label: 'فردا ۰۹:۰۰', val: `${tomorrow} 09:00` },
              { label: 'هفته بعد', val: `${addJalaliDays(today, 7)} 09:00` },
            ].map((opt) => (
              <button
                key={opt.val}
                type="button"
                onClick={() => {
                  onChange({ reminder: opt.val });
                  setActiveEditor(null);
                }}
                className="rounded-md bg-secondary px-2 py-1 text-[11.5px] hover:bg-secondary/80 cursor-pointer"
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      );
    }

    if (key === 'box') {
      return (
        <div className="max-h-52 space-y-0.5 overflow-y-auto p-1.5 text-right">
          <button
            type="button"
            onClick={() => {
              onChange({ boxId: null });
              setActiveEditor(null);
            }}
            className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-[12px] text-muted-foreground hover:bg-secondary cursor-pointer"
          >
            بدون باکس
          </button>
          {boxes.map((b) => (
            <button
              key={b.id}
              type="button"
              onClick={() => {
                onChange({ boxId: b.id });
                setActiveEditor(null);
              }}
              className={cn(
                'flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-[12px] hover:bg-secondary cursor-pointer',
                value.boxId === b.id && 'bg-secondary font-semibold'
              )}
            >
              <RiFolderLine className="size-3.5 text-muted-foreground" />
              <span className="truncate">{b.title}</span>
            </button>
          ))}
        </div>
      );
    }

    if (key === 'tags') {
      const current = value.tagIds ?? [];
      return (
        <div className="max-h-52 space-y-0.5 overflow-y-auto p-1.5 text-right">
          {tags.length === 0 ? (
            <div className="px-2 py-2 text-[11.5px] text-muted-foreground">برچسبی وجود ندارد</div>
          ) : (
            tags.map((t) => {
              const active = current.includes(t.id);
              const c = getTagColor(t);
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    const next = active
                      ? current.filter((x) => x !== t.id)
                      : [...current, t.id];
                    onChange({ tagIds: next });
                  }}
                  className={cn(
                    'flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-[12px] hover:bg-secondary cursor-pointer',
                    active && 'bg-secondary/75 font-semibold'
                  )}
                >
                  <RiHashtag className={cn('size-3.5', c.text)} />
                  <span className="flex-1 truncate">{t.name}</span>
                  {active && <span className="text-[10px]">✓</span>}
                </button>
              );
            })
          )}
        </div>
      );
    }

    if (key === 'location') {
      return (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            onChange({ location: locationDraft.trim() || undefined });
            setActiveEditor(null);
          }}
          className="space-y-2 p-2 text-right"
        >
          <div className="text-[11px] font-semibold text-muted-foreground">مکان یا آدرس</div>
          <div className="flex gap-1.5">
            <input
              value={locationDraft}
              onChange={(e) => setLocationDraft(e.target.value)}
              placeholder="مثلاً دفتر، کافه، لینک جلسه..."
              className="h-8 flex-1 rounded-md border border-border bg-background px-2 text-[12px] outline-none"
            />
            <button
              type="submit"
              className="rounded-md bg-foreground px-2.5 text-[11.5px] font-medium text-background cursor-pointer"
            >
              ثبت
            </button>
          </div>
        </form>
      );
    }

    if (key === 'linkedNote') {
      return (
        <div className="max-h-52 space-y-0.5 overflow-y-auto p-1.5 text-right">
          {notes.slice(0, 15).map((n) => (
            <button
              key={n.id}
              type="button"
              onClick={() => {
                onChange({ linkedNoteId: n.id });
                setActiveEditor(null);
              }}
              className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-[12px] hover:bg-secondary cursor-pointer"
            >
              <RiFileTextLine className="size-3.5 text-muted-foreground" />
              <span className="truncate">{n.title || 'یادداشت بدون عنوان'}</span>
            </button>
          ))}
        </div>
      );
    }

    return null;
  };

  return (
    <div className={cn('flex flex-wrap items-center gap-1.5', className)}>
      {/* Populated Pills */}
      {value.dueDate && (
        <Popover
          open={activeEditor === 'dueDate'}
          onOpenChange={(o) => setActiveEditor(o ? 'dueDate' : null)}
        >
          <PopoverTrigger asChild>
            <button type="button" className={pillCls}>
              <RiCalendarLine className="size-3 text-muted-foreground" />
              <span>{toPersianDigits(value.dueDate)}</span>
            </button>
          </PopoverTrigger>
          <PopoverContent align="start" className="w-60 p-1">
            {renderInlineEditor('dueDate')}
          </PopoverContent>
        </Popover>
      )}

      {value.dueTime && (
        <Popover
          open={activeEditor === 'dueTime'}
          onOpenChange={(o) => setActiveEditor(o ? 'dueTime' : null)}
        >
          <PopoverTrigger asChild>
            <button type="button" className={pillCls}>
              <RiTimeLine className="size-3 text-muted-foreground" />
              <span>{toPersianDigits(value.dueTime)}</span>
            </button>
          </PopoverTrigger>
          <PopoverContent align="start" className="w-56 p-1">
            {renderInlineEditor('dueTime')}
          </PopoverContent>
        </Popover>
      )}

      {value.durationMinutes && (
        <Popover
          open={activeEditor === 'duration'}
          onOpenChange={(o) => setActiveEditor(o ? 'duration' : null)}
        >
          <PopoverTrigger asChild>
            <button type="button" className={pillCls}>
              <RiTimeLine className="size-3 text-muted-foreground" />
              <span>{toPersianDigits(value.durationMinutes)} دقیقه</span>
            </button>
          </PopoverTrigger>
          <PopoverContent align="start" className="w-60 p-1">
            {renderInlineEditor('duration')}
          </PopoverContent>
        </Popover>
      )}

      {value.priority && (
        <Popover
          open={activeEditor === 'priority'}
          onOpenChange={(o) => setActiveEditor(o ? 'priority' : null)}
        >
          <PopoverTrigger asChild>
            <button
              type="button"
              className={cn(
                'inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11.5px] font-medium cursor-pointer',
                PRIORITY_LABELS[value.priority].cls
              )}
            >
              <RiFlagLine className="size-3" />
              <span>{PRIORITY_LABELS[value.priority].label}</span>
            </button>
          </PopoverTrigger>
          <PopoverContent align="start" className="w-60 p-1">
            {renderInlineEditor('priority')}
          </PopoverContent>
        </Popover>
      )}

      {value.reminder && (
        <span className={pillCls}>
          <RiAlarmLine className="size-3 text-amber-500" />
          <span>{toPersianDigits(value.reminder)}</span>
          <button
            type="button"
            onClick={() => onChange({ reminder: null })}
            className="text-muted-foreground hover:text-foreground cursor-pointer"
          >
            <RiCloseLine className="size-3" />
          </button>
        </span>
      )}

      {selectedBox && (
        <Popover
          open={activeEditor === 'box'}
          onOpenChange={(o) => setActiveEditor(o ? 'box' : null)}
        >
          <PopoverTrigger asChild>
            <button type="button" className={pillCls}>
              <RiFolderLine className="size-3 text-muted-foreground" />
              <span>{selectedBox.title}</span>
            </button>
          </PopoverTrigger>
          <PopoverContent align="start" className="w-56 p-1">
            {renderInlineEditor('box')}
          </PopoverContent>
        </Popover>
      )}

      {selectedTags.map((tag) => {
        const c = getTagColor(tag);
        return (
          <span
            key={tag.id}
            className={cn(
              'inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11.5px] font-medium',
              c.tint,
              c.text
            )}
          >
            <span>#{tag.name}</span>
            <button
              type="button"
              onClick={() =>
                onChange({ tagIds: (value.tagIds ?? []).filter((id) => id !== tag.id) })
              }
              className="opacity-70 hover:opacity-100 cursor-pointer"
            >
              <RiCloseLine className="size-3" />
            </button>
          </span>
        );
      })}

      {value.location && (
        <span className={pillCls}>
          <RiMapPinLine className="size-3 text-muted-foreground" />
          <span>{value.location}</span>
          <button
            type="button"
            onClick={() => onChange({ location: undefined })}
            className="text-muted-foreground hover:text-foreground cursor-pointer"
          >
            <RiCloseLine className="size-3" />
          </button>
        </span>
      )}

      {linkedNote && (
        <span className={pillCls}>
          <RiFileTextLine className="size-3 text-muted-foreground" />
          <span className="max-w-[140px] truncate">{linkedNote.title}</span>
          <button
            type="button"
            onClick={() => onChange({ linkedNoteId: null })}
            className="text-muted-foreground hover:text-foreground cursor-pointer"
          >
            <RiCloseLine className="size-3" />
          </button>
        </span>
      )}

      {/* `+` Add Property Popover */}
      {unpopulatedProps.length > 0 && (
        <Popover
          open={plusOpen}
          onOpenChange={(open) => {
            setPlusOpen(open);
            if (!open && activeEditor && !isPopulated(activeEditor)) {
              setActiveEditor(null);
            }
          }}
        >
          <PopoverTrigger asChild>
            <button
              type="button"
              aria-label="افزودن ویژگی"
              title="افزودن ویژگی"
              className="inline-flex size-6 items-center justify-center rounded-full border border-dashed border-border/80 text-muted-foreground transition-colors hover:border-foreground/40 hover:bg-secondary/60 hover:text-foreground cursor-pointer"
            >
              <RiAddLine className="size-3.5" />
            </button>
          </PopoverTrigger>
          <PopoverContent align="start" className="w-56 p-1.5 text-right">
            {activeEditor && !isPopulated(activeEditor) ? (
              <div>
                <button
                  type="button"
                  onClick={() => setActiveEditor(null)}
                  className="mb-1 px-2 text-[10.5px] text-muted-foreground hover:text-foreground cursor-pointer"
                >
                  → بازگشت به فهرست
                </button>
                {renderInlineEditor(activeEditor)}
              </div>
            ) : (
              <div className="space-y-0.5">
                <div className="px-2 py-1 text-[10.5px] font-semibold text-muted-foreground">
                  افزودن ویژگی
                </div>
                {unpopulatedProps.map((key) => {
                  const Icon = PROP_META[key].icon;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => {
                        if (key === 'cover') {
                          setPlusOpen(false);
                          onOpenCoverPicker?.();
                          return;
                        }
                        if (key === 'background') {
                          setPlusOpen(false);
                          onOpenBackgroundPicker?.();
                          return;
                        }
                        setActiveEditor(key);
                      }}
                      className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-[12px] text-foreground transition-colors hover:bg-secondary cursor-pointer"
                    >
                      <Icon className="size-3.5 text-muted-foreground" />
                      <span>{PROP_META[key].label}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </PopoverContent>
        </Popover>
      )}
    </div>
  );
};
