import {
  getTodayJalaliKey,
  addJalaliDays,
  nextWeekendFrom,
  parseJalaliKey,
  jalaliToDate,
  getIranianDayOfWeek,
} from './jalali';
import type { TimeOfDay } from '@/types/models';

/**
 * One parser for every task input in the app. It understands the Persian and
 * English inline tokens (`امروز`, `فردا`, `@today`, `#برچسب`, `!!`, `~۳۰د`,
 * `ساعت ۱۴:۳۰`, `صبح`, weekdays), returns exact spans for highlighting, and
 * can skip tokens the user asked to keep as plain title text.
 */
export interface ParsedQuickEntry {
  rawText: string;
  cleanTitle: string;
  detectedType: 'task' | 'note' | 'event';
  priority?: 1 | 2 | 3;
  dueDate?: string; // YYYY/MM/DD
  time?: string; // HH:MM
  timeOfDay?: TimeOfDay;
  recurrenceRule?: string;
  tags: string[];
  mentions: string[];
}

export interface HighlightSpan {
  start: number;
  end: number;
  type: 'date' | 'priority' | 'tag' | 'time' | 'timeOfDay' | 'duration';
  text: string;
  label?: string;
  value?: any;
}

export interface QuickTokensResult {
  rawText: string;
  cleanTitle: string;
  tokens: HighlightSpan[];
  dueDate?: string;
  priority?: 1 | 2 | 3;
  tags: string[];
  time?: string;
  timeOfDay?: TimeOfDay;
  durationMinutes?: number;
}

/** The compact parser result used by quick-add rows and project forms. */
export interface ParsedQuickTask {
  cleanTitle: string;
  /** Only set when a date token was actually written (not a fallback). */
  dueDate?: string;
  priority?: 1 | 2 | 3;
  durationMinutes?: number;
  tagNames: string[];
  time?: string;
  timeOfDay?: TimeOfDay;
}

export interface ExtractOptions {
  /** Token texts (exact) the user chose to keep in the title. */
  keep?: string[];
}

const ACTION_VERBS_REGEX =
  /^(باید|بخر|خرید|تماس|زنگ|بزن|بگیر|انجام|برو|ارسال|بفرست|فرستادن|جلسه|پیگیری|پرداخت|چک|کامل|تکمیل|حل|بنویس|آماده|یادآوری|ورزش|تمرین|کار|بررسی|مصرف)\b/i;

const RECURRENCE_REGEX =
  /(هر\s*(?:روز|هفته|ماه|سال|شنبه|یکشنبه|دوشنبه|سه‌شنبه|سه شنبه|چهارشنبه|پنج‌شنبه|پنج شنبه|جمعه))/i;

const WEEKDAY_MAP: Record<string, number> = {
  شنبه: 0,
  یکشنبه: 1,
  دوشنبه: 2,
  'سه‌شنبه': 3,
  'سه شنبه': 3,
  چهارشنبه: 4,
  'پنج‌شنبه': 5,
  'پنج شنبه': 5,
  جمعه: 6,
};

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

function getNextWeekdayDate(baseKey: string, targetIranianDay: number): string {
  const curJ = parseJalaliKey(baseKey);
  const curDate = jalaliToDate(curJ.jy, curJ.jm, curJ.jd);
  const curDay = getIranianDayOfWeek(curDate);
  const diff = (targetIranianDay - curDay + 7) % 7 || 7;
  return addJalaliDays(baseKey, diff);
}

/**
 * Extract tokens with exact start/end indices for inline highlighting and clean title generation.
 */
export function extractQuickTokens(
  text: string,
  currentSelectedDate?: string,
  options?: ExtractOptions
): QuickTokensResult {
  if (!text) {
    return {
      rawText: '',
      cleanTitle: '',
      tokens: [],
      tags: [],
    };
  }

  const keep = options?.keep ?? [];
  const todayKey = getTodayJalaliKey();
  let detectedDueDate: string | undefined = undefined;
  let detectedPriority: 1 | 2 | 3 | undefined = undefined;
  let detectedTime: string | undefined = undefined;
  let detectedDuration: number | undefined = undefined;
  const detectedTags: string[] = [];

  const foundSpans: HighlightSpan[] = [];

  // Helper to test regex matches while recording start & end
  const scanPattern = (
    regex: RegExp,
    type: HighlightSpan['type'],
    handler: (match: RegExpExecArray) => { value: any; label?: string } | null
  ) => {
    // Clone regex with 'g' flag
    const flags = regex.flags.includes('g') ? regex.flags : `${regex.flags}g`;
    const r = new RegExp(regex.source, flags);
    let m: RegExpExecArray | null;
    while ((m = r.exec(text)) !== null) {
      const matchIndex = m.index;
      // If there's a capture group for boundary like (?:^|[\s،,])(word), offset appropriately
      let tokenText = m[0];
      let startIndex = matchIndex;
      let endIndex = matchIndex + tokenText.length;

      // Handle leading separator if matched
      if (m[1] !== undefined && m[0] !== m[1]) {
        const prefixLen = m[0].indexOf(m[1]);
        startIndex += prefixLen;
        tokenText = m[1];
        endIndex = startIndex + tokenText.length;
      }

      // An undone chip stays plain title text: no span, no side effect.
      if (keep.includes(tokenText.trim())) continue;

      const res = handler(m);
      if (res) {
        foundSpans.push({
          start: startIndex,
          end: endIndex,
          type,
          text: tokenText,
          label: res.label,
          value: res.value,
        });
      }
    }
  };

  // 1. Tags (#tag)
  scanPattern(/(?:^|[\s])(#[\p{L}\w_-]+)/gu, 'tag', (m) => {
    const rawTag = (m[1] || m[0]).trim();
    const cleanTag = rawTag.replace(/^#/, '');
    if (cleanTag && !detectedTags.includes(cleanTag)) {
      detectedTags.push(cleanTag);
    }
    return { value: cleanTag, label: `#${cleanTag}` };
  });

  // 2. Priority: p1/p2/p3, !1/!2/!3, !!!/!!/!, !فوری/!مهم/!متوسط/!کم
  scanPattern(
    /(?:^|[\s])(!{1,3}|![123]|![فوریزیادمهم‌]+|!متوسط|!کم|[pP][123])(?=$|[\s،,])/gu,
    'priority',
    (m) => {
      const token = (m[1] || m[0]).trim();
      let p: 1 | 2 | 3 = 1;
      let label = 'کم';
      if (/^!{3}$|^!3$|^!(?:فوری|زیاد)$|^[pP]1$/.test(token)) {
        p = 3;
        label = 'فوری (P1)';
      } else if (/^!{2}$|^!2$|^!متوسط$|^!مهم$|^[pP]2$/.test(token)) {
        p = 2;
        label = 'متوسط (P2)';
      } else if (/^!$|^!1$|^!کم$|^[pP]3$/.test(token)) {
        p = 1;
        label = 'کم (P3)';
      }
      detectedPriority = p;
      return { value: p, label };
    }
  );

  // 3. Duration: ~30m, ~۳۰د, ~1h, ~۲س
  scanPattern(
    /(?:^|[\s])(~[0-9۰-۹]+\s*(?:m|min|د|دقیقه|h|hr|س|ساعت)?)(?=$|[\s،,])/giu,
    'duration',
    (m) => {
      const token = (m[1] || m[0]).trim();
      const parts = token.match(/^~([0-9۰-۹]+)\s*(m|min|د|دقیقه|h|hr|س|ساعت)?$/i);
      if (!parts) return null;
      const n = parseInt(toAsciiDigits(parts[1]), 10);
      if (!Number.isFinite(n) || n <= 0) return null;
      const isHours = Boolean(parts[2] && /^(h|hr|س|ساعت)$/i.test(parts[2]));
      detectedDuration = isHours ? n * 60 : n;
      return { value: detectedDuration, label: `${n} ${isHours ? 'ساعت' : 'دقیقه'}` };
    }
  );

  // 4. Time: ساعت N:MM or ساعت N
  scanPattern(
    /(?:^|[\s])((?:ساعت\s*)[0-9۰-۹]{1,2}(?::[0-9۰-۹]{2})?)(?=$|[\s،,])/giu,
    'time',
    (m) => {
      const fullTimeStr = toAsciiDigits((m[1] || m[0]).trim());
      const timeParts = fullTimeStr.match(/(?:ساعت\s*)(\d{1,2})(?::(\d{2}))?/i);
      if (timeParts) {
        const hour = Math.min(23, parseInt(timeParts[1], 10)).toString().padStart(2, '0');
        const min = Math.min(59, parseInt(timeParts[2] || '00', 10)).toString().padStart(2, '0');
        detectedTime = `${hour}:${min}`;
        return { value: detectedTime, label: detectedTime };
      }
      return null;
    }
  );

  // 5. Dates: امروز/today، فردا/tomorrow، پس‌فردا، آخر هفته، هفته بعد، روزهای هفته
  scanPattern(
    /(?:^|[\s،,])(@?(?:امروز|today|فردا|tomorrow|پس‌?فردا|پس\s+فردا|آخر\s*هفته|آخرهفته|هفته\s*(?:بعد|آینده)|شنبه|یکشنبه|دوشنبه|سه‌شنبه|سه\s+شنبه|چهارشنبه|پنج‌شنبه|پنج\s+شنبه|جمعه))(?=$|[\s،,])/giu,
    'date',
    (m) => {
      const rawWord = (m[1] || m[0]).trim();
      const word = rawWord.replace(/^@/, '');
      const lower = word.toLowerCase();
      let d = todayKey;
      let label = word;

      if (word === 'امروز' || lower === 'today') {
        d = todayKey;
        label = 'امروز';
      } else if (word === 'فردا' || lower === 'tomorrow') {
        d = addJalaliDays(todayKey, 1);
        label = 'فردا';
      } else if (/^پس‌?فردا$|^پس\s+فردا$/.test(word)) {
        d = addJalaliDays(todayKey, 2);
        label = 'پس‌فردا';
      } else if (/^آخر\s*هفته$|^آخرهفته$/.test(word)) {
        d = nextWeekendFrom(todayKey);
        label = 'آخر هفته';
      } else if (/^هفته\s*(?:بعد|آینده)$/.test(word)) {
        d = addJalaliDays(todayKey, 7);
        label = 'هفته بعد';
      } else {
        const normalized = word.replace(/\s+/g, ' ');
        for (const [name, dow] of Object.entries(WEEKDAY_MAP)) {
          if (name === normalized || name === word) {
            d = getNextWeekdayDate(todayKey, dow);
            label = name;
            break;
          }
        }
      }

      detectedDueDate = d;
      return { value: d, label };
    }
  );

  // 6. Time of Day: صبح / بامداد / طول روز / ظهر / بعدازظهر / عصر / غروب / شب
  let detectedTimeOfDay: TimeOfDay | undefined = undefined;
  scanPattern(
    /(?:^|[\s،,])(صبح|بامداد|اول\s*وقت|طول\s*روز|وسط\s*روز|ظهر|بعدازظهر|بعد\s*از\s*ظهر|عصر|غروب|شب|سر\s*شب)(?=$|[\s،,])/giu,
    'timeOfDay',
    (m) => {
      const word = (m[1] || m[0]).trim();
      if (/^(صبح|بامداد|اول\s*وقت)$/.test(word)) {
        detectedTimeOfDay = 'morning';
        return { value: 'morning', label: 'صبح' };
      } else if (/^(ظهر|طول\s*روز|وسط\s*روز)$/.test(word)) {
        detectedTimeOfDay = 'day';
        return { value: 'day', label: 'ظهر' };
      } else if (/^(بعدازظهر|بعد\s*از\s*ظهر|عصر|غروب|شب|سر\s*شب)$/.test(word)) {
        detectedTimeOfDay = 'evening';
        return { value: 'evening', label: 'عصر و شب' };
      }
      return null;
    }
  );

  // If timeOfDay was not explicitly stated but a time was parsed (e.g. 08:30)
  const foundTime = foundSpans.find((s) => s.type === 'time');
  if (!detectedTimeOfDay && foundTime && typeof foundTime.value === 'string') {
    const hourNum = parseInt(foundTime.value.split(':')[0], 10);
    if (!isNaN(hourNum)) {
      if (hourNum >= 5 && hourNum < 12) detectedTimeOfDay = 'morning';
      else if (hourNum >= 12 && hourNum < 17) detectedTimeOfDay = 'day';
      else detectedTimeOfDay = 'evening';
    }
  }

  // Sort spans by startIndex and eliminate any overlaps
  foundSpans.sort((a, b) => a.start - b.start);
  const resolvedSpans: HighlightSpan[] = [];
  let lastEnd = 0;
  for (const span of foundSpans) {
    if (span.start >= lastEnd) {
      resolvedSpans.push(span);
      lastEnd = span.end;
    }
  }

  // Generate clean title by removing all matched spans
  let cleanTitle = '';
  let cursor = 0;
  for (const span of resolvedSpans) {
    if (span.start > cursor) {
      cleanTitle += text.substring(cursor, span.start);
    }
    cursor = span.end;
  }
  if (cursor < text.length) {
    cleanTitle += text.substring(cursor);
  }

  cleanTitle = cleanTitle.replace(/\s+/g, ' ').trim();

  return {
    rawText: text,
    cleanTitle: cleanTitle || text.trim(),
    tokens: resolvedSpans,
    dueDate: detectedDueDate || currentSelectedDate,
    priority: detectedPriority,
    tags: detectedTags,
    time: detectedTime,
    timeOfDay: detectedTimeOfDay || 'anytime',
    durationMinutes: detectedDuration,
  };
}

export function parseQuickInput(
  text: string,
  currentSelectedDate?: string
): ParsedQuickEntry {
  const tokenized = extractQuickTokens(text, currentSelectedDate);
  const trimmed = text.trim();
  if (!trimmed) {
    return {
      rawText: '',
      cleanTitle: '',
      detectedType: 'note',
      tags: [],
      mentions: [],
    };
  }

  // Recurrence rule (هر روز، هر هفته...)
  let recurrenceRule: string | undefined;
  const recurrenceMatch = trimmed.match(RECURRENCE_REGEX);
  if (recurrenceMatch) {
    recurrenceRule = recurrenceMatch[0].trim();
  }

  // Mentions (@name) — date tokens like @today / @امروز are not mentions.
  const mentions: string[] = [];
  const mentionMatches = trimmed.match(/@([\p{L}\w_-]+)/gu);
  if (mentionMatches) {
    mentionMatches.forEach((m) => {
      const cleanMention = m.replace('@', '').trim();
      if (
        cleanMention &&
        !/^(امروز|فردا|today|tomorrow|پس‌?فردا)$/i.test(cleanMention) &&
        !mentions.includes(cleanMention)
      ) {
        mentions.push(cleanMention);
      }
    });
  }

  // Type detection
  let detectedType: 'task' | 'note' | 'event' = 'note';
  if (
    recurrenceRule ||
    (tokenized.time &&
      (tokenized.cleanTitle.includes('جلسه') ||
        tokenized.cleanTitle.includes('دکتر') ||
        tokenized.cleanTitle.includes('دارو') ||
        tokenized.cleanTitle.includes('قرار')))
  ) {
    detectedType = 'event';
  } else if (
    tokenized.priority !== undefined ||
    ACTION_VERBS_REGEX.test(trimmed) ||
    trimmed.startsWith('/') ||
    trimmed.includes('باید')
  ) {
    detectedType = 'task';
  }

  return {
    rawText: trimmed,
    cleanTitle: tokenized.cleanTitle || trimmed,
    detectedType,
    priority: tokenized.priority,
    dueDate: tokenized.dueDate,
    time: tokenized.time,
    timeOfDay: tokenized.timeOfDay,
    recurrenceRule,
    tags: tokenized.tags,
    mentions,
  };
}

/**
 * Compact parse used by quick-add rows: strips inline tokens and reports only
 * what was actually written (no fallback date, no fallback time of day).
 */
export function parseQuickTaskInput(raw: string, options?: ExtractOptions): ParsedQuickTask {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { cleanTitle: '', tagNames: [] };
  }
  const result = extractQuickTokens(trimmed, undefined, options);
  const dateSpan = result.tokens.find((span) => span.type === 'date');
  const timeOfDaySpan = result.tokens.find((span) => span.type === 'timeOfDay');

  return {
    cleanTitle: result.cleanTitle || trimmed,
    dueDate: typeof dateSpan?.value === 'string' ? dateSpan.value : undefined,
    priority: result.priority,
    durationMinutes: result.durationMinutes,
    tagNames: result.tags,
    time: result.time,
    timeOfDay: timeOfDaySpan ? result.timeOfDay : undefined,
  };
}
