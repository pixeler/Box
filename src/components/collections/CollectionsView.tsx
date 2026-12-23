import React, { useMemo, useState } from 'react';
import {
  COLLECTION_TEMPLATES,
  OPTION_COLORS,
  OPTION_COLOR_STYLES,
  PROPERTY_TYPE_LABELS,
  SUMMARY_MODE_LABELS,
  computePropertySummary,
  exportCollectionToCsv,
  useCollections,
  type CollectionEntry,
  type CollectionItem,
  type CollectionProperty,
  type CollectionPropertyType,
  type CollectionSelectOption,
  type CollectionSummaryMode,
  type OptionColorId,
} from '@/lib/collections';
import { toPersianDigits } from '@/lib/jalali';
import { cn } from '@/lib/utils';
import { toast } from '@/lib/toast';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import {
  RiAddLine,
  RiArrowDownSLine,
  RiArrowLeftSLine,
  RiArrowRightSLine,
  RiCalendarLine,
  RiCheckboxBlankCircleLine,
  RiCheckboxCircleFill,
  RiCheckboxLine,
  RiCloseLine,
  RiDeleteBinLine,
  RiDownload2Line,
  RiExternalLinkLine,
  RiFileTextLine,
  RiFilter3Line,
  RiHashtag,
  RiLayoutGridLine,
  RiLink,
  RiListCheck2,
  RiMoneyDollarCircleLine,
  RiMoreLine,
  RiPriceTag3Line,
  RiStarFill,
  RiStarLine,
  RiTableLine,
  RiText,
} from '@remixicon/react';

function propertyIcon(type: CollectionPropertyType): React.ElementType {
  switch (type) {
    case 'price':
      return RiMoneyDollarCircleLine;
    case 'number':
      return RiHashtag;
    case 'select':
      return RiPriceTag3Line;
    case 'date':
      return RiCalendarLine;
    case 'checkbox':
      return RiCheckboxLine;
    case 'url':
      return RiLink;
    default:
      return RiText;
  }
}

/**
 * Woday-style dark floating Properties Manager & Edit Property Popover
 * (matches screenshots 8 & 9: list of properties -> drill into Edit Property with colored options & summary).
 */
const PropertiesManagerPopover: React.FC<{
  properties: CollectionProperty[];
  onSaveProperties: (next: CollectionProperty[]) => void;
  trigger: React.ReactNode;
  initialEditingId?: string | null;
}> = ({ properties, onSaveProperties, trigger, initialEditingId = null }) => {
  const [open, setOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(initialEditingId);
  const [draft, setDraft] = useState<CollectionProperty | null>(null);
  const [newOptionLabel, setNewOptionLabel] = useState('');

  const startEdit = (prop: CollectionProperty) => {
    setEditingId(prop.id);
    setDraft({
      ...prop,
      options: prop.options ? prop.options.map((o) => ({ ...o })) : [],
    });
    setNewOptionLabel('');
  };

  const handleOpenChange = (nextOpen: boolean) => {
    setOpen(nextOpen);
    if (nextOpen && initialEditingId) {
      const target = properties.find((p) => p.id === initialEditingId);
      if (target) startEdit(target);
    } else if (!nextOpen) {
      setEditingId(null);
      setDraft(null);
    }
  };

  const handleCreateProperty = () => {
    const newProp: CollectionProperty = {
      id: `prop-${Date.now()}`,
      name: 'ویژگی جدید',
      type: 'text',
      summary: 'none',
      options: [],
    };
    onSaveProperties([...properties, newProp]);
    startEdit(newProp);
  };

  const handleAddOption = () => {
    if (!draft) return;
    const label = newOptionLabel.trim();
    if (!label) return;
    const nextColor: OptionColorId =
      OPTION_COLORS[(draft.options?.length ?? 0) % OPTION_COLORS.length];
    const opt: CollectionSelectOption = {
      id: `opt-${Date.now()}`,
      label,
      color: nextColor,
    };
    setDraft({ ...draft, options: [...(draft.options ?? []), opt] });
    setNewOptionLabel('');
  };

  const handleSaveDraft = () => {
    if (!draft || !editingId) return;
    const cleaned: CollectionProperty = {
      ...draft,
      name: draft.name.trim() || 'بدون نام',
      currency: draft.type === 'price' ? draft.currency || 'تومان' : undefined,
    };
    onSaveProperties(properties.map((p) => (p.id === editingId ? cleaned : p)));
    setEditingId(null);
    setDraft(null);
  };

  const handleDeleteDraft = () => {
    if (!editingId) return;
    onSaveProperties(properties.filter((p) => p.id !== editingId));
    setEditingId(null);
    setDraft(null);
  };

  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
      <PopoverTrigger asChild>{trigger}</PopoverTrigger>
      <PopoverContent
        align="start"
        className="w-[310px] border-white/10 bg-[#18181b] p-0 text-[#f4f4f5] shadow-2xl"
      >
        {draft ? (
          <div dir="rtl" className="p-3.5 space-y-3 text-right">
            <div className="flex items-center gap-1.5 border-b border-white/10 pb-2.5">
              <button
                type="button"
                onClick={() => {
                  setEditingId(null);
                  setDraft(null);
                }}
                className="flex size-6 items-center justify-center rounded-md text-white/60 hover:bg-white/10 hover:text-white cursor-pointer"
              >
                <RiArrowRightSLine className="size-4" />
              </button>
              <span className="text-[13px] font-semibold">ویرایش ویژگی</span>
            </div>

            <div className="space-y-2.5 text-[12px]">
              <div className="flex items-center gap-2">
                <span className="w-16 shrink-0 text-white/60">نام</span>
                <input
                  value={draft.name}
                  onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                  className="h-8 flex-1 rounded-lg border border-white/12 bg-white/5 px-2.5 text-white outline-none focus:border-sky-400"
                />
              </div>

              <div className="flex items-center gap-2">
                <span className="w-16 shrink-0 text-white/60">نوع</span>
                <select
                  value={draft.type}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      type: e.target.value as CollectionPropertyType,
                    })
                  }
                  className="h-8 flex-1 rounded-lg border border-white/12 bg-[#232328] px-2 text-white outline-none"
                >
                  {(Object.keys(PROPERTY_TYPE_LABELS) as CollectionPropertyType[]).map((t) => (
                    <option key={t} value={t}>
                      {PROPERTY_TYPE_LABELS[t]}
                    </option>
                  ))}
                </select>
              </div>

              {draft.type === 'select' && (
                <div className="space-y-1.5 pt-1">
                  <div className="text-[11px] font-medium text-white/60">گزینه‌ها</div>
                  <div className="max-h-36 space-y-1 overflow-y-auto">
                    {(draft.options ?? []).map((opt, idx) => (
                      <div
                        key={opt.id}
                        className="flex items-center gap-2 rounded-lg border border-white/10 bg-white/5 px-2 py-1"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            const nextColor =
                              OPTION_COLORS[
                                (OPTION_COLORS.indexOf(opt.color) + 1) % OPTION_COLORS.length
                              ];
                            const nextOpts = [...(draft.options ?? [])];
                            nextOpts[idx] = { ...opt, color: nextColor };
                            setDraft({ ...draft, options: nextOpts });
                          }}
                          title="تغییر رنگ"
                          className="size-3 shrink-0 rounded-full cursor-pointer"
                          style={{ backgroundColor: OPTION_COLOR_STYLES[opt.color].dot }}
                        />
                        <input
                          value={opt.label}
                          onChange={(e) => {
                            const nextOpts = [...(draft.options ?? [])];
                            nextOpts[idx] = { ...opt, label: e.target.value };
                            setDraft({ ...draft, options: nextOpts });
                          }}
                          className="min-w-0 flex-1 bg-transparent text-[12px] text-white outline-none"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setDraft({
                              ...draft,
                              options: (draft.options ?? []).filter((o) => o.id !== opt.id),
                            })
                          }
                          className="text-white/45 hover:text-rose-400 cursor-pointer"
                        >
                          <RiCloseLine className="size-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                  <div className="flex gap-1.5 pt-1">
                    <input
                      value={newOptionLabel}
                      onChange={(e) => setNewOptionLabel(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddOption();
                        }
                      }}
                      placeholder="گزینه جدید..."
                      className="h-7 flex-1 rounded-lg border border-white/12 bg-white/5 px-2 text-[11.5px] text-white outline-none placeholder:text-white/35"
                    />
                    <button
                      type="button"
                      onClick={handleAddOption}
                      className="rounded-lg bg-white/12 px-2.5 text-[11px] font-medium text-white hover:bg-white/20 cursor-pointer"
                    >
                      افزودن
                    </button>
                  </div>
                </div>
              )}

              <div className="flex items-center gap-2 pt-1">
                <span className="w-16 shrink-0 text-white/60">خلاصه</span>
                <select
                  value={draft.summary ?? 'none'}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      summary: e.target.value as CollectionSummaryMode,
                    })
                  }
                  className="h-8 flex-1 rounded-lg border border-white/12 bg-[#232328] px-2 text-white outline-none"
                >
                  {(Object.keys(SUMMARY_MODE_LABELS) as CollectionSummaryMode[]).map((m) => (
                    <option key={m} value={m}>
                      {SUMMARY_MODE_LABELS[m]}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex items-center justify-between border-t border-white/10 pt-2.5">
              <button
                type="button"
                onClick={handleDeleteDraft}
                className="text-[11.5px] font-medium text-rose-400 hover:text-rose-300 cursor-pointer"
              >
                حذف
              </button>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setEditingId(null);
                    setDraft(null);
                  }}
                  className="rounded-lg bg-white/10 px-2.5 py-1 text-[11.5px] text-white/80 hover:bg-white/15 cursor-pointer"
                >
                  انصراف
                </button>
                <button
                  type="button"
                  onClick={handleSaveDraft}
                  className="rounded-lg bg-sky-500 px-3 py-1 text-[11.5px] font-semibold text-white hover:bg-sky-400 cursor-pointer"
                >
                  ذخیره
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div dir="rtl" className="p-2.5 text-right">
            <div className="mb-1.5 flex items-center justify-between px-1.5 pb-1.5 border-b border-white/10">
              <span className="text-[13px] font-semibold">ویژگی‌ها</span>
              <button
                type="button"
                onClick={handleCreateProperty}
                title="افزودن ویژگی جدید"
                className="flex size-6 items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20 cursor-pointer"
              >
                <RiAddLine className="size-4" />
              </button>
            </div>
            <div className="max-h-64 space-y-0.5 overflow-y-auto">
              {properties.map((prop) => {
                const Icon = propertyIcon(prop.type);
                return (
                  <button
                    key={prop.id}
                    type="button"
                    onClick={() => startEdit(prop)}
                    className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-[12px] transition-colors hover:bg-white/10 cursor-pointer"
                  >
                    <Icon className="size-3.5 shrink-0 text-white/55" />
                    <span className="min-w-0 flex-1 truncate font-medium text-white">
                      {prop.name}
                    </span>
                    <span className="text-[11px] text-white/45">
                      {PROPERTY_TYPE_LABELS[prop.type]}
                    </span>
                    <RiArrowLeftSLine className="size-3.5 text-white/35" />
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
};

/**
 * Entry Side-Peek Panel (matches screenshots 5, 6, 7):
 * Editable title, inline interactive property pills (with Woday dark floating Select menu), and notes.
 */
const CollectionEntryPeek: React.FC<{
  collection: CollectionItem;
  entry: CollectionEntry;
  onUpdateEntry: (patch: Partial<CollectionEntry>) => void;
  onDeleteEntry: () => void;
  onClose: () => void;
}> = ({ collection, entry, onUpdateEntry, onDeleteEntry, onClose }) => {
  const [editingPropId, setEditingPropId] = useState<string | null>(null);
  const [textDraft, setTextDraft] = useState('');

  const setVal = (propId: string, val: string | number | boolean | null) => {
    onUpdateEntry({
      values: { ...entry.values, [propId]: val },
    });
  };

  return (
    <aside
      dir="rtl"
      className="flex h-full w-full flex-col bg-background text-foreground"
    >
      {/* Top bar */}
      <header className="flex shrink-0 items-center justify-between px-4 py-3.5">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-secondary/70 px-2.5 py-1 text-[11.5px] font-medium text-foreground">
          <span>{collection.icon}</span>
          <span>{collection.title}</span>
        </span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => onUpdateEntry({ favorite: !entry.favorite })}
            className={cn(
              'flex size-7 items-center justify-center rounded-full text-muted-foreground hover:bg-secondary cursor-pointer',
              entry.favorite && 'text-amber-500'
            )}
            title="علاقه‌مندی"
          >
            {entry.favorite ? <RiStarFill className="size-4" /> : <RiStarLine className="size-4" />}
          </button>
          <button
            type="button"
            onClick={onDeleteEntry}
            className="flex size-7 items-center justify-center rounded-full text-muted-foreground hover:bg-destructive/10 hover:text-destructive cursor-pointer"
            title="حذف مورد"
          >
            <RiDeleteBinLine className="size-4" />
          </button>
          <button
            type="button"
            onClick={onClose}
            className="flex size-7 items-center justify-center rounded-full text-muted-foreground hover:bg-secondary hover:text-foreground cursor-pointer"
            title="بستن"
          >
            <RiCloseLine className="size-4" />
          </button>
        </div>
      </header>

      {/* Body */}
      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 pb-8 pt-2">
        <div className="flex items-center gap-2">
          <RiFileTextLine className="size-5 shrink-0 text-muted-foreground/60" />
          <input
            value={entry.title}
            onChange={(e) => onUpdateEntry({ title: e.target.value })}
            placeholder="نام مورد..."
            className="min-w-0 flex-1 bg-transparent text-[20px] font-bold text-foreground outline-none placeholder:text-muted-foreground/50"
          />
        </div>

        {/* Inline Interactive Property Pills */}
        <div className="flex flex-wrap items-center gap-1.5">
          {collection.properties.map((prop) => {
            const Icon = propertyIcon(prop.type);
            const rawVal = entry.values[prop.id];

            if (prop.type === 'checkbox') {
              const checked = Boolean(rawVal);
              return (
                <button
                  key={prop.id}
                  type="button"
                  onClick={() => setVal(prop.id, !checked)}
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11.5px] font-medium transition-colors cursor-pointer',
                    checked
                      ? 'bg-secondary text-foreground'
                      : 'border border-dashed border-border/75 text-muted-foreground hover:bg-secondary/40'
                  )}
                >
                  {checked ? (
                    <RiCheckboxCircleFill className="size-3.5 text-foreground" />
                  ) : (
                    <RiCheckboxBlankCircleLine className="size-3.5" />
                  )}
                  <span>{prop.name}</span>
                </button>
              );
            }

            if (prop.type === 'select') {
              const opt = prop.options?.find((o) => o.id === rawVal);
              return (
                <Popover
                  key={prop.id}
                  open={editingPropId === prop.id}
                  onOpenChange={(o) => setEditingPropId(o ? prop.id : null)}
                >
                  <PopoverTrigger asChild>
                    <button
                      type="button"
                      className={cn(
                        'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11.5px] font-medium transition-colors cursor-pointer',
                        opt
                          ? OPTION_COLOR_STYLES[opt.color].pill
                          : 'border border-dashed border-border/75 text-muted-foreground hover:bg-secondary/40'
                      )}
                    >
                      {!opt && <Icon className="size-3.5" />}
                      <span>{opt ? opt.label : prop.name}</span>
                    </button>
                  </PopoverTrigger>
                  <PopoverContent
                    align="start"
                    className="w-48 border-white/10 bg-[#18181b] p-2 shadow-2xl"
                  >
                    <div className="flex flex-col items-start gap-1.5">
                      {(prop.options ?? []).map((o) => (
                        <button
                          key={o.id}
                          type="button"
                          onClick={() => {
                            setVal(prop.id, o.id);
                            setEditingPropId(null);
                          }}
                          className={cn(
                            'rounded-full px-3 py-1 text-[12px] font-semibold transition-transform hover:scale-[1.03] cursor-pointer',
                            OPTION_COLOR_STYLES[o.color].darkPill
                          )}
                        >
                          {o.label}
                        </button>
                      ))}
                      {opt && (
                        <button
                          type="button"
                          onClick={() => {
                            setVal(prop.id, null);
                            setEditingPropId(null);
                          }}
                          className="mt-1 px-2 text-[11px] text-white/45 hover:text-white cursor-pointer"
                        >
                          پاک کردن
                        </button>
                      )}
                    </div>
                  </PopoverContent>
                </Popover>
              );
            }

            const hasValue = rawVal !== null && rawVal !== undefined && rawVal !== '';
            const displayVal =
              prop.type === 'price' && hasValue
                ? `${toPersianDigits(Number(rawVal).toLocaleString('en-US'))} ${prop.currency ?? ''}`.trim()
                : hasValue
                ? toPersianDigits(String(rawVal))
                : '';

            return (
              <Popover
                key={prop.id}
                open={editingPropId === prop.id}
                onOpenChange={(o) => {
                  if (o) {
                    setEditingPropId(prop.id);
                    setTextDraft(hasValue ? String(rawVal) : '');
                  } else {
                    setEditingPropId(null);
                  }
                }}
              >
                <PopoverTrigger asChild>
                  <button
                    type="button"
                    className={cn(
                      'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11.5px] transition-colors cursor-pointer',
                      hasValue
                        ? 'bg-secondary/75 font-medium text-foreground'
                        : 'border border-dashed border-border/75 text-muted-foreground hover:bg-secondary/40'
                    )}
                  >
                    <Icon className="size-3.5 text-muted-foreground" />
                    <span className="text-muted-foreground">{prop.name}</span>
                    {hasValue && <span className="font-semibold text-foreground">{displayVal}</span>}
                  </button>
                </PopoverTrigger>
                <PopoverContent align="start" className="w-60 p-2.5">
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      const v = textDraft.trim();
                      if (!v) {
                        setVal(prop.id, null);
                      } else if (prop.type === 'price' || prop.type === 'number') {
                        const n = Number(v.replace(/,/g, ''));
                        setVal(prop.id, Number.isFinite(n) ? n : null);
                      } else {
                        setVal(prop.id, v);
                      }
                      setEditingPropId(null);
                    }}
                    className="space-y-2 text-right"
                  >
                    <div className="text-[11px] font-semibold text-muted-foreground">{prop.name}</div>
                    <div className="flex gap-1.5">
                      <input
                        autoFocus
                        type={prop.type === 'price' || prop.type === 'number' ? 'number' : 'text'}
                        dir={prop.type === 'url' ? 'ltr' : 'rtl'}
                        value={textDraft}
                        onChange={(e) => setTextDraft(e.target.value)}
                        placeholder={
                          prop.type === 'url'
                            ? 'https://example.com'
                            : prop.type === 'date'
                            ? '۱۴۰۵/۰۹/۱۵'
                            : 'مقدار...'
                        }
                        className="h-8 flex-1 rounded-lg border border-border bg-background px-2.5 text-[12px] text-foreground outline-none focus:border-ring"
                      />
                      <button
                        type="submit"
                        className="rounded-lg bg-foreground px-2.5 text-[11.5px] font-medium text-background cursor-pointer"
                      >
                        ثبت
                      </button>
                    </div>
                  </form>
                </PopoverContent>
              </Popover>
            );
          })}
        </div>

        {/* Notes area */}
        <div className="pt-2">
          <div className="mb-2 flex items-center gap-1.5 text-[11.5px] font-semibold text-muted-foreground">
            <RiFileTextLine className="size-3.5" />
            <span>یادداشت</span>
          </div>
          <textarea
            value={entry.notes ?? ''}
            onChange={(e) => onUpdateEntry({ notes: e.target.value })}
            rows={8}
            placeholder="یادداشت یا جزئیات بیشتر درباره این مورد بنویسید..."
            className="w-full resize-none rounded-xl bg-transparent text-[13px] leading-relaxed text-foreground outline-none placeholder:text-muted-foreground/55"
          />
        </div>
      </div>
    </aside>
  );
};

export const CollectionsView: React.FC = () => {
  const {
    collections,
    createFromTemplate,
    createBlank,
    updateCollection,
    deleteCollection,
  } = useCollections();
  const [selectedCollectionId, setSelectedCollectionId] = useState<string | null>(null);
  const [selectedEntryId, setSelectedEntryId] = useState<string | null>(null);

  const activeCollection = useMemo(
    () => collections.find((c) => c.id === selectedCollectionId) ?? null,
    [collections, selectedCollectionId]
  );

  const activeEntry = useMemo(
    () => activeCollection?.entries.find((e) => e.id === selectedEntryId) ?? null,
    [activeCollection, selectedEntryId]
  );

  const handleCreateEntry = (col: CollectionItem) => {
    const now = new Date().toISOString();
    const entry: CollectionEntry = {
      id: `ent-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title: '',
      values: {},
      createdAt: now,
      updatedAt: now,
    };
    updateCollection(col.id, { entries: [...col.entries, entry] });
    setSelectedEntryId(entry.id);
  };

  const handleUpdateEntry = (
    col: CollectionItem,
    entryId: string,
    patch: Partial<CollectionEntry>
  ) => {
    const now = new Date().toISOString();
    updateCollection(col.id, {
      entries: col.entries.map((e) =>
        e.id === entryId ? { ...e, ...patch, updatedAt: now } : e
      ),
    });
  };

  const handleDeleteEntry = (col: CollectionItem, entryId: string) => {
    updateCollection(col.id, {
      entries: col.entries.filter((e) => e.id !== entryId),
    });
    if (selectedEntryId === entryId) setSelectedEntryId(null);
    toast.show('مورد حذف شد');
  };

  // --- DETAIL VIEW OF A SINGLE COLLECTION ---
  if (activeCollection) {
    const summaryLine = activeCollection.properties
      .map((p) => {
        const s = computePropertySummary(p, activeCollection.entries);
        return s && s !== '—' ? `${p.name}: ${s}` : null;
      })
      .filter(Boolean)
      .join(' · ');

    return (
      <div dir="rtl" className="flex h-full min-h-0 w-full flex-1 overflow-hidden">
        <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto px-5 py-4 sm:px-7">
          {/* Breadcrumb + Top Actions */}
          <div className="flex items-center justify-between gap-2 pb-4">
            <div className="flex items-center gap-1.5 text-[12px] text-muted-foreground">
              <button
                type="button"
                onClick={() => {
                  setSelectedCollectionId(null);
                  setSelectedEntryId(null);
                }}
                className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 hover:bg-secondary hover:text-foreground cursor-pointer"
              >
                <RiTableLine className="size-3.5" />
                <span>مجموعه‌ها</span>
              </button>
              <span>/</span>
              <span className="font-semibold text-foreground">{activeCollection.title}</span>
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => handleCreateEntry(activeCollection)}
                title="مورد جدید"
                className="flex size-7 items-center justify-center rounded-full bg-secondary/70 text-foreground hover:bg-secondary cursor-pointer"
              >
                <RiAddLine className="size-4" />
              </button>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button
                    type="button"
                    className="flex size-7 items-center justify-center rounded-full bg-secondary/70 text-muted-foreground hover:bg-secondary hover:text-foreground cursor-pointer"
                  >
                    <RiMoreLine className="size-4" />
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-44">
                  <DropdownMenuItem
                    variant="destructive"
                    onSelect={() => {
                      deleteCollection(activeCollection.id);
                      setSelectedCollectionId(null);
                      setSelectedEntryId(null);
                      toast.show('مجموعه حذف شد');
                    }}
                  >
                    <RiDeleteBinLine className="size-4" />
                    <span>حذف مجموعه</span>
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </div>

          {/* Collection Title */}
          <div className="flex items-center gap-2.5">
            <span className="text-[28px] leading-none">{activeCollection.icon}</span>
            <input
              value={activeCollection.title}
              onChange={(e) =>
                updateCollection(activeCollection.id, { title: e.target.value })
              }
              className="min-w-0 flex-1 bg-transparent font-darvish text-[28px] font-bold leading-10 text-foreground outline-none"
            />
          </div>

          {/* Schema Properties Strip (clicking any pill opens Properties Manager) */}
          <div className="mt-3 flex flex-wrap items-center gap-1.5">
            {activeCollection.properties.map((prop) => {
              const Icon = propertyIcon(prop.type);
              const summary = computePropertySummary(prop, activeCollection.entries);
              return (
                <PropertiesManagerPopover
                  key={prop.id}
                  properties={activeCollection.properties}
                  initialEditingId={prop.id}
                  onSaveProperties={(next) =>
                    updateCollection(activeCollection.id, { properties: next })
                  }
                  trigger={
                    <button
                      type="button"
                      className="inline-flex items-center gap-1.5 rounded-full bg-secondary/55 px-2.5 py-1 text-[11.5px] font-medium text-foreground/85 transition-colors hover:bg-secondary cursor-pointer"
                    >
                      <Icon className="size-3.5 text-muted-foreground" />
                      <span>{prop.name}</span>
                      {summary && summary !== '—' && (
                        <span className="font-semibold text-foreground">{summary}</span>
                      )}
                    </button>
                  }
                />
              );
            })}

            <PropertiesManagerPopover
              properties={activeCollection.properties}
              onSaveProperties={(next) =>
                updateCollection(activeCollection.id, { properties: next })
              }
              trigger={
                <button
                  type="button"
                  title="مدیریت یا افزودن ویژگی"
                  className="inline-flex size-7 items-center justify-center rounded-full border border-dashed border-border/80 text-muted-foreground hover:bg-secondary/60 hover:text-foreground cursor-pointer"
                >
                  <RiAddLine className="size-3.5" />
                </button>
              }
            />
          </div>

          {/* View Tab Bar */}
          <div className="mt-4 flex items-center justify-between border-b border-border/45 pb-2">
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-lg bg-secondary/70 px-2.5 py-1 text-[12px] font-semibold text-foreground">
                <RiFilter3Line className="size-3.5" />
                <span>جدول</span>
              </span>
            </div>
            <div className="flex items-center gap-2">
              {summaryLine && (
                <span className="text-[11.5px] tabular-nums text-muted-foreground">
                  Σ {summaryLine}
                </span>
              )}
              {activeCollection.entries.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    exportCollectionToCsv(activeCollection);
                    toast.success('فایل CSV آمادهٔ دانلود شد.');
                  }}
                  title="خروجی اکسل (CSV)"
                  className="inline-flex items-center gap-1 rounded-lg border border-border/65 bg-secondary/50 px-2.5 py-1 text-[11.5px] font-medium text-foreground transition-colors hover:bg-secondary cursor-pointer"
                >
                  <RiDownload2Line className="size-3.5" />
                  <span>خروجی CSV</span>
                </button>
              )}
            </div>
          </div>

          {/* Empty entries or Table */}
          {activeCollection.entries.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center py-16 text-center">
              <p className="text-[13px] text-muted-foreground">هنوز موردی ثبت نشده است.</p>
              <div className="mt-4 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleCreateEntry(activeCollection)}
                  className="inline-flex items-center gap-1.5 rounded-full bg-secondary px-4 py-1.5 text-[12.5px] font-semibold text-foreground hover:bg-secondary/80 cursor-pointer"
                >
                  <RiAddLine className="size-4" />
                  <span>مورد جدید</span>
                </button>
                <PropertiesManagerPopover
                  properties={activeCollection.properties}
                  onSaveProperties={(next) =>
                    updateCollection(activeCollection.id, { properties: next })
                  }
                  trigger={
                    <button
                      type="button"
                      className="inline-flex items-center gap-1.5 rounded-full bg-secondary/50 px-3.5 py-1.5 text-[12.5px] font-medium text-muted-foreground hover:bg-secondary hover:text-foreground cursor-pointer"
                    >
                      <RiFilter3Line className="size-3.5" />
                      <span>ویژگی‌ها...</span>
                    </button>
                  }
                />
              </div>
            </div>
          ) : (
            <div className="mt-3 overflow-x-auto">
              <table className="w-full border-collapse text-right text-[12.5px]">
                <thead>
                  <tr className="text-[10.5px] uppercase text-muted-foreground/75">
                    <th className="py-2 pe-3 font-medium">نام</th>
                    {activeCollection.properties.map((p) => (
                      <th key={p.id} className="px-2.5 py-2 font-medium">
                        {p.name}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {activeCollection.entries.map((entry) => {
                    const selected = entry.id === selectedEntryId;
                    return (
                      <tr
                        key={entry.id}
                        onClick={() => setSelectedEntryId(entry.id)}
                        className={cn(
                          'transition-colors cursor-pointer rounded-xl',
                          selected ? 'bg-secondary/75' : 'hover:bg-secondary/40'
                        )}
                      >
                        <td className="py-2.5 pe-3 font-semibold text-foreground">
                          <div className="flex items-center gap-2">
                            <RiFileTextLine className="size-3.5 shrink-0 text-muted-foreground/60" />
                            <span>{entry.title || 'مورد بدون عنوان'}</span>
                          </div>
                        </td>
                        {activeCollection.properties.map((prop) => {
                          const val = entry.values[prop.id];
                          if (prop.type === 'select') {
                            const opt = prop.options?.find((o) => o.id === val);
                            return (
                              <td key={prop.id} className="px-2.5 py-2.5">
                                {opt ? (
                                  <span
                                    className={cn(
                                      'inline-block rounded-full px-2.5 py-0.5 text-[11px] font-semibold',
                                      OPTION_COLOR_STYLES[opt.color].pill
                                    )}
                                  >
                                    {opt.label}
                                  </span>
                                ) : (
                                  <span className="text-muted-foreground/40">—</span>
                                )}
                              </td>
                            );
                          }
                          if (prop.type === 'checkbox') {
                            return (
                              <td key={prop.id} className="px-2.5 py-2.5">
                                {val ? (
                                  <RiCheckboxCircleFill className="size-4 text-foreground" />
                                ) : (
                                  <RiCheckboxBlankCircleLine className="size-4 text-muted-foreground/40" />
                                )}
                              </td>
                            );
                          }
                          if (prop.type === 'price' && val !== null && val !== undefined && val !== '') {
                            return (
                              <td key={prop.id} className="px-2.5 py-2.5 tabular-nums text-foreground">
                                {toPersianDigits(Number(val).toLocaleString('en-US'))}{' '}
                                <span className="text-[10.5px] text-muted-foreground">
                                  {prop.currency}
                                </span>
                              </td>
                            );
                          }
                          if (prop.type === 'url' && val) {
                            return (
                              <td key={prop.id} className="px-2.5 py-2.5">
                                <a
                                  href={
                                    /^https?:\/\//i.test(String(val))
                                      ? String(val)
                                      : `https://${val}`
                                  }
                                  target="_blank"
                                  rel="noreferrer"
                                  onClick={(e) => e.stopPropagation()}
                                  className="inline-flex items-center gap-1 text-sky-600 hover:underline dark:text-sky-400"
                                >
                                  <span className="max-w-[120px] truncate">{String(val)}</span>
                                  <RiExternalLinkLine className="size-3" />
                                </a>
                              </td>
                            );
                          }
                          return (
                            <td key={prop.id} className="px-2.5 py-2.5 text-muted-foreground">
                              {val ? toPersianDigits(String(val)) : '—'}
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr>
                    <td colSpan={activeCollection.properties.length + 1} className="pt-2">
                      <button
                        type="button"
                        onClick={() => handleCreateEntry(activeCollection)}
                        className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-[12px] text-muted-foreground hover:bg-secondary/50 hover:text-foreground cursor-pointer"
                      >
                        <RiAddLine className="size-3.5" />
                        <span>مورد جدید</span>
                      </button>
                    </td>
                  </tr>
                  <tr className="text-[11px] text-muted-foreground">
                    <td className="pt-3 pe-3 tabular-nums">
                      {toPersianDigits(activeCollection.entries.length)} مورد
                    </td>
                    {activeCollection.properties.map((prop) => {
                      const summary = computePropertySummary(prop, activeCollection.entries);
                      return (
                        <td key={prop.id} className="px-2.5 pt-3">
                          {summary && (
                            <div>
                              <div className="text-[9.5px] uppercase opacity-60">
                                {prop.summary === 'avg'
                                  ? 'میانگین'
                                  : prop.summary === 'count'
                                  ? 'تعداد'
                                  : 'مجموع'}
                              </div>
                              <div className="font-bold tabular-nums text-foreground">
                                {summary}
                              </div>
                            </div>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
        </div>

        {/* Left Side-Peek for Selected Entry */}
        {activeEntry && (
          <div className="w-[380px] shrink-0 border-s border-border/60 max-lg:fixed max-lg:inset-0 max-lg:z-50 max-lg:w-full">
            <CollectionEntryPeek
              collection={activeCollection}
              entry={activeEntry}
              onUpdateEntry={(patch) =>
                handleUpdateEntry(activeCollection, activeEntry.id, patch)
              }
              onDeleteEntry={() => handleDeleteEntry(activeCollection, activeEntry.id)}
              onClose={() => setSelectedEntryId(null)}
            />
          </div>
        )}
      </div>
    );
  }

  // --- COLLECTIONS INDEX PAGE ---
  return (
    <div dir="rtl" className="flex h-full min-h-0 w-full flex-1 flex-col overflow-y-auto px-5 py-5 sm:px-7">
      <div className="mx-auto flex w-full max-w-[820px] flex-1 flex-col">
        {/* Header */}
        <header className="flex items-center justify-between gap-3">
          <h1 className="font-darvish text-[28px] font-semibold leading-9 text-foreground">
            مجموعه‌ها
          </h1>
          <div className="flex items-center gap-1.5">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  className="inline-flex h-8 items-center gap-1.5 rounded-full bg-secondary/70 px-3 text-[12px] font-medium text-foreground hover:bg-secondary cursor-pointer"
                >
                  <RiLayoutGridLine className="size-3.5 text-muted-foreground" />
                  <span>از قالب آماده</span>
                  <RiArrowDownSLine className="size-3.5 text-muted-foreground" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-52 p-1.5">
                {COLLECTION_TEMPLATES.map((tpl) => (
                  <DropdownMenuItem
                    key={tpl.id}
                    onSelect={() => {
                      const created = createFromTemplate(tpl);
                      setSelectedCollectionId(created.id);
                    }}
                  >
                    <span className="text-[14px]">{tpl.icon}</span>
                    <span className="flex-1">{tpl.title}</span>
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>

            <button
              type="button"
              onClick={() => {
                const created = createBlank();
                setSelectedCollectionId(created.id);
              }}
              aria-label="مجموعه جدید"
              className="flex size-8 items-center justify-center rounded-full bg-secondary/70 text-foreground hover:bg-secondary cursor-pointer"
            >
              <RiAddLine className="size-4" />
            </button>
          </div>
        </header>

        {/* Tabs bar */}
        <div className="mt-4 flex items-center gap-2 border-b border-border/45 pb-2">
          <span className="inline-flex items-center gap-1.5 rounded-lg bg-secondary/70 px-2.5 py-1 text-[12px] font-semibold text-foreground">
            <RiListCheck2 className="size-3.5" />
            <span>لیست</span>
          </span>
        </div>

        {/* Empty State or Collections List */}
        {collections.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center py-16 text-center">
            <p className="max-w-md text-[13px] leading-relaxed text-muted-foreground">
              هنوز مجموعه‌ای نساخته‌ای. اشتراک‌ها، گارانتی‌ها، مدارک، کتاب‌ها و هر چیزی که
              ستون‌ها و ویژگی‌های خاص خودش را دارد اینجا منظم نگه دار.
            </p>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={() => {
                  const created = createBlank();
                  setSelectedCollectionId(created.id);
                }}
                className="inline-flex items-center gap-1.5 rounded-full bg-secondary px-4 py-2 text-[12.5px] font-semibold text-foreground hover:bg-secondary/80 cursor-pointer"
              >
                <RiAddLine className="size-4" />
                <span>مجموعه جدید</span>
              </button>

              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button
                    type="button"
                    className="inline-flex items-center gap-1.5 rounded-full bg-secondary/60 px-4 py-2 text-[12.5px] font-medium text-foreground hover:bg-secondary cursor-pointer"
                  >
                    <RiLayoutGridLine className="size-4 text-muted-foreground" />
                    <span>از قالب آماده</span>
                    <RiArrowDownSLine className="size-3.5 text-muted-foreground" />
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="center" className="w-56 p-1.5">
                  {COLLECTION_TEMPLATES.map((tpl) => (
                    <DropdownMenuItem
                      key={tpl.id}
                      onSelect={() => {
                        const created = createFromTemplate(tpl);
                        setSelectedCollectionId(created.id);
                      }}
                    >
                      <span className="text-[14px]">{tpl.icon}</span>
                      <span className="flex-1">{tpl.title}</span>
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </div>
        ) : (
          <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {collections.map((col) => (
              <div
                key={col.id}
                onClick={() => setSelectedCollectionId(col.id)}
                className="task-item-card group flex items-center justify-between gap-3 rounded-2xl border border-border/60 bg-card/80 px-4 py-3.5 text-right transition-colors hover:border-border cursor-pointer"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span className="text-[22px] leading-none">{col.icon}</span>
                  <div className="min-w-0">
                    <div className="truncate text-[14px] font-semibold text-foreground">
                      {col.title}
                    </div>
                    <div className="mt-0.5 text-[11px] text-muted-foreground">
                      {toPersianDigits(col.entries.length)} مورد ·{' '}
                      {toPersianDigits(col.properties.length)} ویژگی
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    deleteCollection(col.id);
                    toast.show('مجموعه حذف شد');
                  }}
                  title="حذف مجموعه"
                  className="flex size-7 shrink-0 items-center justify-center rounded-lg text-muted-foreground opacity-0 transition-opacity hover:bg-destructive/10 hover:text-destructive group-hover:opacity-100 cursor-pointer"
                >
                  <RiDeleteBinLine className="size-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
