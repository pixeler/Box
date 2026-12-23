import { useEffect, useState } from 'react';
import { toPersianDigits } from './jalali';
import { db } from './db/dexie';

export type CollectionPropertyType =
  | 'price'
  | 'number'
  | 'select'
  | 'date'
  | 'checkbox'
  | 'url'
  | 'text';

export type CollectionSummaryMode = 'none' | 'sum' | 'avg' | 'count';

export type OptionColorId = 'blue' | 'purple' | 'amber' | 'rose' | 'emerald' | 'slate';

export interface CollectionSelectOption {
  id: string;
  label: string;
  color: OptionColorId;
}

export interface CollectionProperty {
  id: string;
  name: string;
  type: CollectionPropertyType;
  options?: CollectionSelectOption[];
  summary?: CollectionSummaryMode;
  currency?: string;
}

export interface CollectionEntry {
  id: string;
  title: string;
  values: Record<string, string | number | boolean | null>;
  notes?: string;
  favorite?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CollectionItem {
  id: string;
  title: string;
  icon: string;
  description?: string;
  properties: CollectionProperty[];
  entries: CollectionEntry[];
  createdAt: string;
  updatedAt: string;
}

export const OPTION_COLOR_STYLES: Record<
  OptionColorId,
  { dot: string; pill: string; darkPill: string }
> = {
  blue: {
    dot: '#3b82f6',
    pill: 'bg-sky-500/15 text-sky-700 dark:text-sky-300',
    darkPill: 'bg-[#193b52] text-[#7cc4fa]',
  },
  purple: {
    dot: '#8b5cf6',
    pill: 'bg-violet-500/15 text-violet-700 dark:text-violet-300',
    darkPill: 'bg-[#312554] text-[#c4b5fd]',
  },
  amber: {
    dot: '#f59e0b',
    pill: 'bg-amber-500/15 text-amber-700 dark:text-amber-300',
    darkPill: 'bg-[#4d3816] text-[#fcd34d]',
  },
  rose: {
    dot: '#f43f5e',
    pill: 'bg-rose-500/15 text-rose-700 dark:text-rose-300',
    darkPill: 'bg-[#4c1d2c] text-[#fda4af]',
  },
  emerald: {
    dot: '#10b981',
    pill: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
    darkPill: 'bg-[#133b2e] text-[#6ee7b7]',
  },
  slate: {
    dot: '#71717a',
    pill: 'bg-secondary text-foreground/85',
    darkPill: 'bg-[#2a2a30] text-[#d4d4d8]',
  },
};

export const OPTION_COLORS: OptionColorId[] = [
  'blue',
  'purple',
  'amber',
  'rose',
  'emerald',
  'slate',
];

export const PROPERTY_TYPE_LABELS: Record<CollectionPropertyType, string> = {
  price: 'قیمت',
  number: 'عدد',
  select: 'انتخابی (Select)',
  date: 'تاریخ',
  checkbox: 'چک‌باکس',
  url: 'وب‌سایت',
  text: 'متن',
};

export const SUMMARY_MODE_LABELS: Record<CollectionSummaryMode, string> = {
  none: 'هیچکدام',
  sum: 'مجموع (Sum)',
  avg: 'میانگین (Average)',
  count: 'تعداد (Count)',
};

export interface CollectionTemplate {
  id: string;
  title: string;
  icon: string;
  description: string;
  properties: CollectionProperty[];
}

export const COLLECTION_TEMPLATES: CollectionTemplate[] = [
  {
    id: 'subscriptions',
    title: 'اشتراک‌ها',
    icon: '💳',
    description: 'مدیریت سرویس‌های ماهانه و سالانه با محاسبه خودکار جمع هزینه',
    properties: [
      { id: 'price', name: 'قیمت', type: 'price', summary: 'sum', currency: 'تومان' },
      {
        id: 'billing',
        name: 'دوره پرداخت',
        type: 'select',
        options: [
          { id: 'monthly', label: 'ماهانه', color: 'blue' },
          { id: 'yearly', label: 'سالانه', color: 'purple' },
          { id: 'weekly', label: 'هفتگی', color: 'amber' },
        ],
      },
      { id: 'renews', name: 'تمدید بعدی', type: 'date' },
      {
        id: 'category',
        name: 'دسته‌بندی',
        type: 'select',
        options: [
          { id: 'streaming', label: 'استریم و سرگرمی', color: 'rose' },
          { id: 'tools', label: 'ابزار کار', color: 'blue' },
          { id: 'ai', label: 'هوش مصنوعی', color: 'purple' },
          { id: 'cloud', label: 'فضای ابری', color: 'emerald' },
        ],
      },
      { id: 'active', name: 'فعال', type: 'checkbox' },
      { id: 'website', name: 'وب‌سایت', type: 'url' },
    ],
  },
  {
    id: 'warranties',
    title: 'گارانتی‌ها',
    icon: '🛡️',
    description: 'ثبت تاریخ پایان گارانتی، فروشنده و شماره سریال کالاها',
    properties: [
      { id: 'expires', name: 'پایان گارانتی', type: 'date' },
      { id: 'store', name: 'فروشگاه', type: 'text' },
      { id: 'price', name: 'قیمت خرید', type: 'price', summary: 'sum', currency: 'تومان' },
      {
        id: 'status',
        name: 'وضعیت',
        type: 'select',
        options: [
          { id: 'valid', label: 'معتبر', color: 'emerald' },
          { id: 'expiring', label: 'نزدیک انقضا', color: 'amber' },
          { id: 'expired', label: 'منقضی', color: 'rose' },
        ],
      },
    ],
  },
  {
    id: 'documents',
    title: 'مدارک و اسناد',
    icon: '🪪',
    description: 'پاسپورت، گواهینامه، قراردادها و تاریخ انقضای آن‌ها',
    properties: [
      {
        id: 'docType',
        name: 'نوع مدرک',
        type: 'select',
        options: [
          { id: 'id', label: 'هویتی', color: 'blue' },
          { id: 'contract', label: 'قرارداد', color: 'purple' },
          { id: 'finance', label: 'مالی', color: 'emerald' },
        ],
      },
      { id: 'number', name: 'شماره سند', type: 'text' },
      { id: 'expires', name: 'تاریخ انقضا', type: 'date' },
      { id: 'location', name: 'محل نگهداری', type: 'text' },
    ],
  },
  {
    id: 'expenses',
    title: 'هزینه‌ها',
    icon: '🧾',
    description: 'ثبت مخارج روزانه و پروژه‌ای با جمع کل خودکار',
    properties: [
      { id: 'amount', name: 'مبلغ', type: 'price', summary: 'sum', currency: 'تومان' },
      { id: 'date', name: 'تاریخ', type: 'date' },
      {
        id: 'category',
        name: 'دسته‌بندی',
        type: 'select',
        options: [
          { id: 'food', label: 'خوراک', color: 'amber' },
          { id: 'work', label: 'کار', color: 'blue' },
          { id: 'home', label: 'خانه', color: 'emerald' },
          { id: 'other', label: 'سایر', color: 'slate' },
        ],
      },
      { id: 'paid', name: 'تسویه‌شده', type: 'checkbox' },
    ],
  },
  {
    id: 'reading',
    title: 'فهرست مطالعه',
    icon: '📚',
    description: 'کتاب‌ها، مقالات و دوره‌ها همراه با وضعیت مطالعه',
    properties: [
      { id: 'author', name: 'نویسنده', type: 'text' },
      {
        id: 'status',
        name: 'وضعیت',
        type: 'select',
        options: [
          { id: 'to-read', label: 'در صف', color: 'slate' },
          { id: 'reading', label: 'در حال مطالعه', color: 'blue' },
          { id: 'done', label: 'تمام‌شده', color: 'emerald' },
        ],
      },
      { id: 'rating', name: 'امتیاز (از ۵)', type: 'number', summary: 'avg' },
      { id: 'link', name: 'لینک', type: 'url' },
    ],
  },
  {
    id: 'bills',
    title: 'قبض‌ها',
    icon: '⚡',
    description: 'قبض‌های دوره‌ای، تاریخ سررسید و وضعیت پرداخت',
    properties: [
      { id: 'amount', name: 'مبلغ', type: 'price', summary: 'sum', currency: 'تومان' },
      { id: 'due', name: 'سررسید', type: 'date' },
      { id: 'paid', name: 'پرداخت‌شده', type: 'checkbox' },
    ],
  },
  {
    id: 'vehicle',
    title: 'خودرو',
    icon: '🚗',
    description: 'سرویس‌های دوره‌ای، بیمه، تعویض روغن و هزینه‌ها',
    properties: [
      { id: 'date', name: 'تاریخ', type: 'date' },
      { id: 'km', name: 'کیلومتر', type: 'number' },
      { id: 'cost', name: 'هزینه', type: 'price', summary: 'sum', currency: 'تومان' },
    ],
  },
  {
    id: 'inventory',
    title: 'لوازم خانه',
    icon: '🏠',
    description: 'فهرست وسایل، اتاق، ارزش و تاریخ خرید',
    properties: [
      { id: 'room', name: 'اتاق / محل', type: 'text' },
      { id: 'price', name: 'ارزش', type: 'price', summary: 'sum', currency: 'تومان' },
      { id: 'bought', name: 'تاریخ خرید', type: 'date' },
    ],
  },
  {
    id: 'gifts',
    title: 'هدایا',
    icon: '🎁',
    description: 'ایده‌های هدیه برای دوستان و خانواده با بودجه و وضعیت خرید',
    properties: [
      { id: 'person', name: 'برای', type: 'text' },
      { id: 'budget', name: 'بودجه', type: 'price', summary: 'sum', currency: 'تومان' },
      { id: 'bought', name: 'خریداری‌شده', type: 'checkbox' },
    ],
  },
  {
    id: 'plants',
    title: 'گیاهان',
    icon: '🪴',
    description: 'برنامه آبیاری، نیاز نوری و محل نگهداری گیاهان',
    properties: [
      {
        id: 'light',
        name: 'نور',
        type: 'select',
        options: [
          { id: 'bright', label: 'نور زیاد', color: 'amber' },
          { id: 'medium', label: 'نور متوسط', color: 'emerald' },
          { id: 'low', label: 'کم‌نور', color: 'slate' },
        ],
      },
      { id: 'watered', name: 'آخرین آبیاری', type: 'date' },
      { id: 'room', name: 'محل', type: 'text' },
    ],
  },
];

const STORAGE_KEY = 'box:collections_v1';
const EVENT_NAME = 'box:collections-change';

export function getStoredCollections(): CollectionItem[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as CollectionItem[]) : [];
  } catch {
    return [];
  }
}

export function saveCollections(items: CollectionItem[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
  } catch {}
  // Mirror to Dexie collections_store for durable offline storage
  void db.collections_store
    .bulkPut(
      items.map((col) => ({
        id: col.id,
        payload: JSON.stringify(col),
        updated_at: col.updatedAt || new Date().toISOString(),
      }))
    )
    .then(async () => {
      const keepIds = new Set(items.map((c) => c.id));
      const all = await db.collections_store.toArray();
      const stale = all.filter((r) => !keepIds.has(r.id)).map((r) => r.id);
      if (stale.length) await db.collections_store.bulkDelete(stale);
    })
    .catch(() => {});
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(EVENT_NAME, { detail: items }));
  }
}

/**
 * Exports a collection as a UTF-8 BOM CSV file compatible with Persian Excel.
 */
export function exportCollectionToCsv(col: CollectionItem): void {
  const esc = (v: unknown) => {
    const s = String(v ?? '').replace(/"/g, '""');
    return `"${s}"`;
  };
  const headers = ['عنوان', ...col.properties.map((p) => p.name), 'یادداشت'];
  const rows = col.entries.map((entry) => [
    esc(entry.title),
    ...col.properties.map((prop) => {
      const val = entry.values[prop.id];
      if (prop.type === 'select' && prop.options) {
        const opt = prop.options.find((o) => o.id === val);
        return esc(opt?.label ?? val ?? '');
      }
      return esc(val ?? '');
    }),
    esc(entry.notes ?? ''),
  ]);
  const csv = '\uFEFF' + [headers.map(esc).join(','), ...rows.map((r) => r.join(','))].join('\r\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${col.title || 'collection'}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function useCollections(): {
  collections: CollectionItem[];
  createFromTemplate: (template: CollectionTemplate) => CollectionItem;
  createBlank: (title?: string) => CollectionItem;
  updateCollection: (id: string, patch: Partial<CollectionItem>) => void;
  deleteCollection: (id: string) => void;
} {
  const [collections, setCollections] = useState<CollectionItem[]>(() => getStoredCollections());

  useEffect(() => {
    // Hydrate from Dexie if present, or migrate existing localStorage data once
    void db.collections_store
      .toArray()
      .then((records) => {
        if (records.length > 0) {
          const parsed: CollectionItem[] = [];
          for (const rec of records) {
            try {
              parsed.push(JSON.parse(rec.payload) as CollectionItem);
            } catch {}
          }
          if (parsed.length > 0) {
            setCollections(parsed);
            try {
              localStorage.setItem(STORAGE_KEY, JSON.stringify(parsed));
            } catch {}
          }
        } else {
          const local = getStoredCollections();
          if (local.length > 0) saveCollections(local);
        }
      })
      .catch(() => {});

    const onChange = (e: Event) => {
      const detail = (e as CustomEvent<CollectionItem[]>).detail;
      if (Array.isArray(detail)) setCollections(detail);
      else setCollections(getStoredCollections());
    };
    window.addEventListener(EVENT_NAME, onChange);
    return () => window.removeEventListener(EVENT_NAME, onChange);
  }, []);

  const commit = (next: CollectionItem[]) => {
    setCollections(next);
    saveCollections(next);
  };

  const createFromTemplate = (template: CollectionTemplate): CollectionItem => {
    const now = new Date().toISOString();
    const item: CollectionItem = {
      id: `col-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title: template.title,
      icon: template.icon,
      description: template.description,
      properties: template.properties.map((p) => ({
        ...p,
        options: p.options ? p.options.map((o) => ({ ...o })) : undefined,
      })),
      entries: [],
      createdAt: now,
      updatedAt: now,
    };
    commit([item, ...collections]);
    return item;
  };

  const createBlank = (title = 'مجموعه جدید'): CollectionItem => {
    const now = new Date().toISOString();
    const item: CollectionItem = {
      id: `col-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title,
      icon: '🗂️',
      properties: [
        {
          id: 'status',
          name: 'وضعیت',
          type: 'select',
          options: [
            { id: 'active', label: 'فعال', color: 'blue' },
            { id: 'done', label: 'تکمیل‌شده', color: 'emerald' },
          ],
        },
        { id: 'date', name: 'تاریخ', type: 'date' },
      ],
      entries: [],
      createdAt: now,
      updatedAt: now,
    };
    commit([item, ...collections]);
    return item;
  };

  const updateCollection = (id: string, patch: Partial<CollectionItem>) => {
    const now = new Date().toISOString();
    commit(
      collections.map((c) => (c.id === id ? { ...c, ...patch, updatedAt: now } : c))
    );
  };

  const deleteCollection = (id: string) => {
    commit(collections.filter((c) => c.id !== id));
  };

  return {
    collections,
    createFromTemplate,
    createBlank,
    updateCollection,
    deleteCollection,
  };
}

export function computePropertySummary(
  prop: CollectionProperty,
  entries: CollectionEntry[]
): string | null {
  const mode = prop.summary ?? 'none';
  if (mode === 'none') return null;

  if (mode === 'count') {
    const filled = entries.filter((e) => {
      const v = e.values[prop.id];
      return v !== null && v !== undefined && v !== '' && v !== false;
    }).length;
    return toPersianDigits(filled);
  }

  const nums = entries
    .map((e) => Number(e.values[prop.id]))
    .filter((n) => Number.isFinite(n) && n !== 0);

  if (nums.length === 0) return '—';
  const sum = nums.reduce((acc, n) => acc + n, 0);
  const val = mode === 'avg' ? Math.round((sum / nums.length) * 10) / 10 : sum;
  const formatted = toPersianDigits(val.toLocaleString('en-US'));
  return prop.type === 'price' && prop.currency ? `${formatted} ${prop.currency}` : formatted;
}
