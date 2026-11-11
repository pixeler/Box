import type { CSSProperties } from 'react';
import type { Tag } from '@/types/models';
import { NOTE_BACKGROUND_PRESETS } from '@/components/notebook/noteTheme';

export interface TagColorPreset {
  id: string;
  name: string;
  /** Solid accent for covers, progress and dots. */
  dot: string;
  /** Readable in both themes when used as text. */
  text: string;
  /** A 10% wash that stays soft in light and dark. */
  tint: string;
  border: string;
  ring: string;
}

/**
 * Tag colours. The first seven are a neutral ramp, so a tag can stay quiet
 * without every neutral tag looking identical; the rest are the accent
 * palette. The hash keeps the same shape, only its colour changes.
 */
export const TAG_COLOR_PRESETS: TagColorPreset[] = [
  {
    id: 'gray-100',
    name: 'خاکستری ۱۰۰',
    dot: '#e2e8f0',
    text: 'text-slate-500 dark:text-slate-300',
    tint: 'bg-slate-500/10',
    border: 'border-slate-500/25',
    ring: 'ring-slate-500/40',
  },
  {
    id: 'gray-200',
    name: 'خاکستری ۲۰۰',
    dot: '#cbd5e1',
    text: 'text-slate-500 dark:text-slate-300',
    tint: 'bg-slate-500/10',
    border: 'border-slate-500/25',
    ring: 'ring-slate-500/40',
  },
  {
    id: 'slate',
    name: 'خاکستری',
    dot: '#94a3b8',
    text: 'text-slate-600 dark:text-slate-300',
    tint: 'bg-slate-500/10',
    border: 'border-slate-500/25',
    ring: 'ring-slate-500/40',
  },
  {
    id: 'gray-400',
    name: 'خاکستری ۴۰۰',
    dot: '#64748b',
    text: 'text-slate-600 dark:text-slate-300',
    tint: 'bg-slate-500/10',
    border: 'border-slate-500/25',
    ring: 'ring-slate-500/40',
  },
  {
    id: 'gray-500',
    name: 'خاکستری ۵۰۰',
    dot: '#475569',
    text: 'text-slate-700 dark:text-slate-200',
    tint: 'bg-slate-500/10',
    border: 'border-slate-500/25',
    ring: 'ring-slate-500/40',
  },
  {
    id: 'gray-600',
    name: 'خاکستری ۶۰۰',
    dot: '#334155',
    text: 'text-slate-700 dark:text-slate-200',
    tint: 'bg-slate-500/10',
    border: 'border-slate-500/25',
    ring: 'ring-slate-500/40',
  },
  {
    id: 'gray-800',
    name: 'خاکستری ۸۰۰',
    dot: '#1e293b',
    text: 'text-slate-800 dark:text-slate-200',
    tint: 'bg-slate-500/10',
    border: 'border-slate-500/25',
    ring: 'ring-slate-500/40',
  },
  {
    id: 'rose',
    name: 'رزی',
    dot: '#f43f5e',
    text: 'text-rose-600 dark:text-rose-400',
    tint: 'bg-rose-500/10',
    border: 'border-rose-500/25',
    ring: 'ring-rose-500/40',
  },
  {
    id: 'red',
    name: 'قرمز',
    dot: '#ef4444',
    text: 'text-red-600 dark:text-red-400',
    tint: 'bg-red-500/10',
    border: 'border-red-500/25',
    ring: 'ring-red-500/40',
  },
  {
    id: 'coral',
    name: 'مرجانی',
    dot: '#fb7185',
    text: 'text-rose-500 dark:text-rose-300',
    tint: 'bg-rose-500/10',
    border: 'border-rose-500/25',
    ring: 'ring-rose-500/40',
  },
  {
    id: 'orange',
    name: 'نارنجی',
    dot: '#f97316',
    text: 'text-orange-600 dark:text-orange-400',
    tint: 'bg-orange-500/10',
    border: 'border-orange-500/25',
    ring: 'ring-orange-500/40',
  },
  {
    id: 'amber',
    name: 'کهربایی',
    dot: '#f59e0b',
    text: 'text-amber-600 dark:text-amber-400',
    tint: 'bg-amber-500/10',
    border: 'border-amber-500/25',
    ring: 'ring-amber-500/40',
  },
  {
    id: 'gold',
    name: 'طلایی',
    dot: '#d4a017',
    text: 'text-yellow-700 dark:text-yellow-300',
    tint: 'bg-yellow-500/10',
    border: 'border-yellow-500/25',
    ring: 'ring-yellow-500/40',
  },
  {
    id: 'yellow',
    name: 'زرد',
    dot: '#eab308',
    text: 'text-yellow-600 dark:text-yellow-300',
    tint: 'bg-yellow-500/10',
    border: 'border-yellow-500/25',
    ring: 'ring-yellow-500/40',
  },
  {
    id: 'lime',
    name: 'لیمویی',
    dot: '#84cc16',
    text: 'text-lime-700 dark:text-lime-400',
    tint: 'bg-lime-500/10',
    border: 'border-lime-500/25',
    ring: 'ring-lime-500/40',
  },
  {
    id: 'green',
    name: 'سبز',
    dot: '#22c55e',
    text: 'text-green-600 dark:text-green-400',
    tint: 'bg-green-500/10',
    border: 'border-green-500/25',
    ring: 'ring-green-500/40',
  },
  {
    id: 'emerald',
    name: 'زمردی',
    dot: '#10b981',
    text: 'text-emerald-600 dark:text-emerald-400',
    tint: 'bg-emerald-500/10',
    border: 'border-emerald-500/25',
    ring: 'ring-emerald-500/40',
  },
  {
    id: 'teal',
    name: 'فیروزه‌ای',
    dot: '#14b8a6',
    text: 'text-teal-600 dark:text-teal-300',
    tint: 'bg-teal-500/10',
    border: 'border-teal-500/25',
    ring: 'ring-teal-500/40',
  },
  {
    id: 'cyan',
    name: 'آبی فیروزه‌ای',
    dot: '#06b6d4',
    text: 'text-cyan-600 dark:text-cyan-300',
    tint: 'bg-cyan-500/10',
    border: 'border-cyan-500/25',
    ring: 'ring-cyan-500/40',
  },
  {
    id: 'sky',
    name: 'آبی آسمانی',
    dot: '#0ea5e9',
    text: 'text-sky-600 dark:text-sky-400',
    tint: 'bg-sky-500/10',
    border: 'border-sky-500/25',
    ring: 'ring-sky-500/40',
  },
  {
    id: 'blue',
    name: 'آبی',
    dot: '#3b82f6',
    text: 'text-blue-600 dark:text-blue-400',
    tint: 'bg-blue-500/10',
    border: 'border-blue-500/25',
    ring: 'ring-blue-500/40',
  },
  {
    id: 'indigo',
    name: 'نیلی',
    dot: '#6366f1',
    text: 'text-indigo-600 dark:text-indigo-400',
    tint: 'bg-indigo-500/10',
    border: 'border-indigo-500/25',
    ring: 'ring-indigo-500/40',
  },
  {
    id: 'violet',
    name: 'بنفش',
    dot: '#8b5cf6',
    text: 'text-violet-600 dark:text-violet-400',
    tint: 'bg-violet-500/10',
    border: 'border-violet-500/25',
    ring: 'ring-violet-500/40',
  },
  {
    id: 'purple',
    name: 'ارغوانی',
    dot: '#a855f7',
    text: 'text-purple-600 dark:text-purple-400',
    tint: 'bg-purple-500/10',
    border: 'border-purple-500/25',
    ring: 'ring-purple-500/40',
  },
  {
    id: 'fuchsia',
    name: 'سرخابی',
    dot: '#d946ef',
    text: 'text-fuchsia-600 dark:text-fuchsia-400',
    tint: 'bg-fuchsia-500/10',
    border: 'border-fuchsia-500/25',
    ring: 'ring-fuchsia-500/40',
  },
  {
    id: 'pink',
    name: 'صورتی',
    dot: '#ec4899',
    text: 'text-pink-600 dark:text-pink-400',
    tint: 'bg-pink-500/10',
    border: 'border-pink-500/25',
    ring: 'ring-pink-500/40',
  },
  {
    id: 'brown',
    name: 'قهوه‌ای',
    dot: '#92400e',
    text: 'text-amber-800 dark:text-amber-200',
    tint: 'bg-amber-800/10',
    border: 'border-amber-800/25',
    ring: 'ring-amber-800/40',
  },
];

/** Stable colour for a tag that has never been given one. */
export function getTagColor(tag?: Pick<Tag, 'id' | 'name' | 'color'> | null): TagColorPreset {
  const chosen = tag?.color
    ? TAG_COLOR_PRESETS.find((preset) => preset.id === tag.color)
    : undefined;
  if (chosen) return chosen;

  // A tag without a chosen colour stays quiet and grey in both themes.
  return TAG_COLOR_PRESETS[2];
}

/** The id to store when this tag is saved, including the deterministic fallback. */
export function getTagColorId(tag?: Pick<Tag, 'id' | 'name' | 'color'> | null): string {
  return getTagColor(tag).id;
}

export interface TagCoverStyle {
  style?: CSSProperties;
  /** Set when the cover is an uploaded image rather than a paper preset. */
  isImage: boolean;
}

/** A stored cover can be a note background preset id or an uploaded data URL. */
export function getTagCoverStyle(cover?: string | null): TagCoverStyle | null {
  if (!cover) return null;
  if (/^(data:|https?:|blob:)/.test(cover)) {
    return {
      isImage: true,
      style: {
        backgroundImage: `url("${cover}")`,
        backgroundSize: 'cover',
        backgroundPosition: 'center',
      },
    };
  }
  const preset = NOTE_BACKGROUND_PRESETS.find((item) => item.id === cover);
  return preset ? { isImage: false, style: preset.style } : null;
}
