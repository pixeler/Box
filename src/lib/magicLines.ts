import { addJalaliDays, getTodayJalaliKey, toPersianDigits } from '@/lib/jalali';

export interface MagicInsight {
  id: string;
  kind: 'calc' | 'budget' | 'unit' | 'date';
  label: string;
  value: string;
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
  '٠': '0',
  '١': '1',
  '٢': '2',
  '٣': '3',
  '٤': '4',
  '٥': '5',
  '٦': '6',
  '٧': '7',
  '٨': '8',
  '٩': '9',
};

function toAsciiDigits(input: string): string {
  return input.replace(/[۰-۹٠-٩]/g, (ch) => PERSIAN_DIGIT_MAP[ch] ?? ch);
}

/**
 * Safe arithmetic expression evaluator (no `eval`). Supports + - * / ( ) and %.
 */
function safeEvalMath(expr: string): number | null {
  const normalized = toAsciiDigits(expr)
    .replace(/×/g, '*')
    .replace(/÷/g, '/')
    .replace(/,/g, '')
    .replace(/(\d+(?:\.\d+)?)\s*%/g, '($1/100)')
    .replace(/\s+/g, '');

  if (!/^[0-9+\-*/().]+$/.test(normalized) || normalized.length < 2) return null;

  try {
    let idx = 0;
    const peek = () => normalized[idx];
    const consume = () => normalized[idx++];

    const parseNumber = (): number => {
      let start = idx;
      if (peek() === '-') idx++;
      while (/[0-9.]/.test(peek() || '')) idx++;
      const n = Number(normalized.slice(start, idx));
      if (!Number.isFinite(n)) throw new Error('nan');
      return n;
    };

    const parseFactor = (): number => {
      if (peek() === '(') {
        consume();
        const val = parseExpr();
        if (consume() !== ')') throw new Error('paren');
        return val;
      }
      if (peek() === '+') {
        consume();
        return parseFactor();
      }
      return parseNumber();
    };

    const parseTerm = (): number => {
      let val = parseFactor();
      while (peek() === '*' || peek() === '/') {
        const op = consume();
        const rhs = parseFactor();
        if (op === '*') val *= rhs;
        else {
          if (rhs === 0) throw new Error('div0');
          val /= rhs;
        }
      }
      return val;
    };

    const parseExpr = (): number => {
      let val = parseTerm();
      while (peek() === '+' || peek() === '-') {
        const op = consume();
        const rhs = parseTerm();
        val = op === '+' ? val + rhs : val - rhs;
      }
      return val;
    };

    const result = parseExpr();
    if (idx !== normalized.length || !Number.isFinite(result)) return null;
    return result;
  } catch {
    return null;
  }
}

export function extractMagicInsights(text: string): {
  insights: MagicInsight[];
  budgetTotal: number | null;
} {
  const insights: MagicInsight[] = [];
  if (!text || !text.trim()) return { insights, budgetTotal: null };

  const lines = text.split('\n');
  let budgetSum = 0;
  let budgetCount = 0;

  for (let i = 0; i < lines.length; i += 1) {
    const raw = lines[i].trim();
    if (!raw) continue;
    const ascii = toAsciiDigits(raw);

    // 1. Inline calculator: `12*450+4000=`
    const calcMatch = ascii.match(/^([0-9+\-*/().,%×÷\s]+)=$/);
    if (calcMatch) {
      const val = safeEvalMath(calcMatch[1]);
      if (val !== null) {
        insights.push({
          id: `calc-${i}`,
          kind: 'calc',
          label: raw.replace(/=$/, '').trim(),
          value: toPersianDigits(
            Number.isInteger(val) ? val.toLocaleString('en-US') : val.toFixed(2)
          ),
        });
      }
      continue;
    }

    // 2. Expense / income ledger: `-500 هزار تومان` or `+12 میلیون` or `-250000`
    const budgetMatch = ascii.match(/^([+-])\s*(\d+(?:[.,]\d+)?)\s*(میلیون|هزار|تومان|ریال)?/);
    if (budgetMatch) {
      const sign = budgetMatch[1] === '-' ? -1 : 1;
      const num = parseFloat(budgetMatch[2].replace(/,/g, ''));
      const unit = budgetMatch[3] || '';
      if (Number.isFinite(num)) {
        const multiplier =
          unit === 'میلیون' ? 1_000_000 : unit === 'هزار' ? 1_000 : 1;
        budgetSum += sign * num * multiplier;
        budgetCount += 1;
      }
      continue;
    }

    // 3. Unit conversions: `5 km in miles`, `120 min in hours`, `2 kg in g`
    const unitMatch = ascii.match(
      /^(\d+(?:\.\d+)?)\s*(km|m|cm|kg|g|min|h|hr|hours?)\s+(?:in|to|به)\s+(miles?|mi|km|m|cm|g|kg|hours?|h|min)$/i
    );
    if (unitMatch) {
      const val = parseFloat(unitMatch[1]);
      const from = unitMatch[2].toLowerCase();
      const to = unitMatch[3].toLowerCase();
      let converted: number | null = null;
      if (from === 'km' && (to === 'mile' || to === 'miles' || to === 'mi')) converted = val * 0.621371;
      else if (from === 'km' && to === 'm') converted = val * 1000;
      else if (from === 'm' && to === 'cm') converted = val * 100;
      else if (from === 'kg' && to === 'g') converted = val * 1000;
      else if (from === 'g' && to === 'kg') converted = val / 1000;
      else if (from === 'min' && (to === 'h' || to === 'hour' || to === 'hours')) converted = val / 60;
      else if ((from === 'h' || from === 'hr' || from === 'hour' || from === 'hours') && to === 'min') converted = val * 60;

      if (converted !== null) {
        insights.push({
          id: `unit-${i}`,
          kind: 'unit',
          label: `${toPersianDigits(val)} ${from} → ${to}`,
          value: toPersianDigits(
            Number.isInteger(converted) ? converted : Number(converted.toFixed(2))
          ),
        });
      }
      continue;
    }

    // 4. Jalali date math: `امروز + 10 روز` or `امروز - 3 روز`
    const dateMatch = ascii.match(/^امروز\s*([+-])\s*(\d+)\s*روز$/);
    if (dateMatch) {
      const offset = (dateMatch[1] === '-' ? -1 : 1) * parseInt(dateMatch[2], 10);
      const target = addJalaliDays(getTodayJalaliKey(), offset);
      insights.push({
        id: `date-${i}`,
        kind: 'date',
        label: raw,
        value: toPersianDigits(target),
      });
    }
  }

  return {
    insights: insights.slice(0, 5),
    budgetTotal: budgetCount >= 2 ? budgetSum : null,
  };
}
