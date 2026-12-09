import { addJalaliDays, getTodayJalaliKey } from './jalali';

export interface ParsedQuickTask {
  cleanTitle: string;
  dueDate?: string;
  priority?: 1 | 2 | 3;
  durationMinutes?: number;
  tagNames: string[];
}

const PERSIAN_DIGIT_MAP: Record<string, string> = {
  '۰': '0',
  '۱': '1',
  '۲': '2',
  '۳': '3',
  '۴': '4',
  '۵': '5',
  '۶': '6',
  '۷': '7',
  '۸': '8',
  '۹': '9',
};

function toAsciiDigits(str: string): string {
  return str.replace(/[۰-۹]/g, (d) => PERSIAN_DIGIT_MAP[d] ?? d);
}

/**
 * Lightweight Persian + English inline syntax parser inspired by Woday (`v4`, `v8`):
 * - Dates: `@امروز`, `@فردا`, `@پس‌فردا`, `@today`, `@tomorrow`, or standalone `امروز` / `فردا`
 * - Priority: `!!!` / `فوری` (3), `!!` / `مهم` (2), `!` (1)
 * - Duration: `~30m`, `~۳۰د`, `~1h`, `~۱س`
 * - Tags: `#برچسب`
 */
export function parseQuickTaskInput(raw: string): ParsedQuickTask {
  let text = raw.trim();
  const today = getTodayJalaliKey();
  let dueDate: string | undefined;
  let priority: 1 | 2 | 3 | undefined;
  let durationMinutes: number | undefined;
  const tagNames: string[] = [];

  // Extract #tags
  text = text.replace(/#([\u0600-\u06FFa-zA-Z0-9_-]+)/g, (_, tag: string) => {
    if (tag && !tagNames.includes(tag)) tagNames.push(tag);
    return ' ';
  });

  // Extract ~duration (e.g. ~30m, ~۳۰د, ~1h, ~۲س)
  text = text.replace(/~([0-9۰-۹]+)\s*(m|min|د|دقیقه|h|hr|س|ساعت)?/gi, (_, num: string, unit?: string) => {
    const n = parseInt(toAsciiDigits(num), 10);
    if (Number.isFinite(n) && n > 0) {
      const isHours = unit && /^(h|hr|س|ساعت)$/i.test(unit);
      durationMinutes = isHours ? n * 60 : n;
    }
    return ' ';
  });

  // Extract priority (!!! / !! / ! or فوری / مهم)
  if (/(?:^|\s)!!!(?=\s|$)/.test(text) || /(?:^|\s)!فوری(?=\s|$)/.test(text)) {
    priority = 3;
    text = text.replace(/(?:^|\s)(?:!!!|!فوری)(?=\s|$)/g, ' ');
  } else if (/(?:^|\s)!!(?=\s|$)/.test(text) || /(?:^|\s)!مهم(?=\s|$)/.test(text)) {
    priority = 2;
    text = text.replace(/(?:^|\s)(?:!!|!مهم)(?=\s|$)/g, ' ');
  } else if (/(?:^|\s)!(?=\s|$)/.test(text)) {
    priority = 1;
    text = text.replace(/(?:^|\s)!(?=\s|$)/g, ' ');
  }

  // Extract date tokens
  if (/(?:^|\s)@?(?:امروز|today)(?=\s|$)/i.test(text)) {
    dueDate = today;
    text = text.replace(/(?:^|\s)@?(?:امروز|today)(?=\s|$)/gi, ' ');
  } else if (/(?:^|\s)@?(?:پس‌فردا|پس فردا)(?=\s|$)/i.test(text)) {
    dueDate = addJalaliDays(today, 2);
    text = text.replace(/(?:^|\s)@?(?:پس‌فردا|پس فردا)(?=\s|$)/gi, ' ');
  } else if (/(?:^|\s)@?(?:فردا|tomorrow)(?=\s|$)/i.test(text)) {
    dueDate = addJalaliDays(today, 1);
    text = text.replace(/(?:^|\s)@?(?:فردا|tomorrow)(?=\s|$)/gi, ' ');
  }

  return {
    cleanTitle: text.replace(/\s+/g, ' ').trim(),
    dueDate,
    priority,
    durationMinutes,
    tagNames,
  };
}
