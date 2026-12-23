/**
 * A small OpenAI-compatible client. One implementation covers Gemini's
 * OpenAI endpoint, OpenAI, OpenRouter and any local server that speaks the same
 * protocol, which keeps the assistant provider-agnostic.
 */
import { getTodayJalaliKey } from '@/lib/jalali';
import type { AiConfig } from './config';
import { AI_TOOLS, TOOL_LABELS, runTool } from './tools';

export interface AiToolCall {
  id: string;
  type: 'function';
  function: { name: string; arguments: string };
}

export interface AiMessage {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string | null;
  tool_calls?: AiToolCall[];
  tool_call_id?: string;
  name?: string;
}

interface CompletionPayload {
  choices?: { message?: { content?: string | null; tool_calls?: AiToolCall[] } }[];
  error?: { message?: string } | string;
  /** Reported by the service when it reports it at all. */
  usage?: { total_tokens?: number; prompt_tokens?: number; completion_tokens?: number };
}

const MAX_TOOL_ROUNDS = 8;

const openAiRoot = (baseUrl: string): string => {
  const base = baseUrl.replace(/\/+$/, '');
  // Google prints its base URL as /v1beta, while the OpenAI-compatible surface
  // of the same project lives under /v1beta/openai. Accepting the printed URL
  // keeps the field matching what Google shows without changing the protocol.
  if (/generativelanguage\.googleapis\.com\/v1beta$/.test(base)) return `${base}/openai`;
  return base;
};

/** Go requires a stable session id; one per page is enough to reuse its cache. */
const OPEN_CODE_SESSION =
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`;

const isOpenCode = (target: string): boolean => {
  try {
    return new URL(target).hostname === 'opencode.ai';
  } catch {
    return false;
  }
};

const authHeaders = (config: AiConfig, target: string): Record<string, string> => {
  const headers: Record<string, string> = { Authorization: `Bearer ${config.apiKey}` };
  if (isOpenCode(target)) {
    headers['x-opencode-session'] = OPEN_CODE_SESSION;
  }
  return headers;
};

/** OpenCode serves its model inventory outside the chat-completions base. */
const modelsTarget = (baseUrl: string): string => {
  const base = baseUrl.replace(/\/+$/, '');
  if (base === 'https://opencode.ai/inference/go/openai/v1') {
    return 'https://opencode.ai/inference/go/v1/models';
  }
  if (base === 'https://opencode.ai/inference/openai/v1') {
    return 'https://opencode.ai/inference/v1/models';
  }
  return `${openAiRoot(base)}/models`;
};

const endpoint = (config: AiConfig): string => `${openAiRoot(config.baseUrl)}/chat/completions`;

/**
 * The models the user's own key can actually reach, read from the service.
 * Nothing is guessed here: an error or an empty list is shown as-is.
 */
export async function listModels(config: AiConfig, signal?: AbortSignal): Promise<string[]> {
  const target = modelsTarget(config.baseUrl);
  let response: Response;
  try {
    response = await fetch(target, {
      headers: authHeaders(config, target),
      signal,
    });
  } catch (error) {
    if ((error as Error)?.name === 'AbortError') throw error;
    throw new Error('فهرست مدل‌ها خوانده نشد؛ اینترنت یا آدرس پایه را بررسی کن.');
  }

  const payload = (await response.json().catch(() => null)) as
    | { data?: { id?: string }[]; models?: { name?: string }[]; error?: { message?: string } | string }
    | null;

  if (!response.ok) {
    const raw = payload?.error;
    throw new Error(
      (typeof raw === 'string' ? raw : raw?.message) ||
        (response.status === 401
          ? 'کلید API پذیرفته نشد (۴۰۱).'
          : `فهرست مدل‌ها خوانده نشد (HTTP ${response.status}).`)
    );
  }

  const ids = [
    ...(payload?.data ?? []).map((item) => item.id ?? ''),
    ...(payload?.models ?? []).map((item) => item.name ?? ''),
  ]
    .map((id) => id.replace(/^models\//, '').trim())
    .filter(Boolean);

  return Array.from(new Set(ids)).sort((a, b) => a.localeCompare(b));
}

async function post(
  config: AiConfig,
  body: Record<string, unknown>,
  signal?: AbortSignal
): Promise<CompletionPayload> {
  const target = endpoint(config);
  const effort =
    config.reasoningEffort === 'max' && !isOpenCode(target) ? 'high' : config.reasoningEffort;
  const requestBody = effort ? { ...body, reasoning_effort: effort } : body;
  let response: Response;
  try {
    response = await fetch(target, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...authHeaders(config, target),
      },
      body: JSON.stringify(requestBody),
      signal,
    });
  } catch (error) {
    if ((error as Error)?.name === 'AbortError') throw error;
    throw new Error('اتصال به سرویس مدل برقرار نشد. آدرس پایه و اینترنت را بررسی کن.');
  }

  const payload = (await response.json().catch(() => null)) as CompletionPayload | null;
  if (!response.ok) {
    const raw = payload?.error;
    const message = typeof raw === 'string' ? raw : raw?.message;
    throw new Error(
      message ||
        (response.status === 401
          ? 'کلید API پذیرفته نشد (۴۰۱).'
          : `سرویس مدل خطا داد (HTTP ${response.status}).`)
    );
  }
  return payload ?? {};
}

const toolPayload = () =>
  AI_TOOLS.map((tool) => ({
    type: 'function' as const,
    function: {
      name: tool.name,
      description: tool.description,
      parameters: tool.inputSchema,
    },
  }));

export function systemPrompt(): string {
  const today = getTodayJalaliKey();
  return [
    'تو «دستیار باکس» هستی؛ دستیار داخل برنامهٔ Box برای یادداشت، کار، پروژه و برنامه‌ریزی.',
    `امروز ${today} در تقویم شمسی است (سال/ماه/روز). هر تاریخی که می‌دهی یا می‌پرسی باید به همین شکل باشد.`,
    'قواعد:',
    '- فارسی، کوتاه و روشن جواب بده؛ پاراگراف‌های کوتاه یا فهرست ساده.',
    '- شناسه (id یا UUID) را هرگز در پاسخ ننویس؛ فقط عنوان، تاریخ و وضعیت. ابزارها شناسه را برمی‌گردانند ولی کاربر به آن نیازی ندارد.',
    '- جدول فقط برای مقایسهٔ چند چیز؛ حداکثر سه ستون، بدون ستون شناسه و بدون ستون‌های تکراری.',
    '- هر تغییری در داده‌ها (ساخت، ویرایش، حذف) فقط با ابزارها انجام می‌شود؛ حدس نزن که چیزی ذخیره شده.',
    '- پیش از حذف بیش از یک مورد، یک‌بار تأیید بگیر. حذف یک مورد مشخص را انجام بده.',
    '- اگر اطلاعات کافی نیست، یک سؤال کوتاه بپرس؛ حدس نزن.',
    '- برنامهٔ چندروزه: یا یک کار تکرارشونده با weekdays بساز (۰=شنبه … ۶=جمعه)، یا برای هر روز یک کار جدا با due_date همان روز. هیچ‌وقت چند کار را روی یک روز نساز و نام روز هفته را در عنوان نگذار؛ تاریخ خودش روز را نشان می‌دهد.',
    '- وقتی چند چیز می‌سازی، یک خلاصهٔ کوتاه بده: چه ساخته شد و برای کدام روزها؛ فهرست بلند و شناسه نه.',
    '- برای کارهای بزرگ (مثل یک کمپین) اول ساختار را در چند خط توضیح بده، بعد تسک‌ها و یادداشت‌ها را بساز.',
  ].join('\n');
}

/** Throws when the key, base URL or model is wrong; the message is user-facing. */
export async function testAssistantConnection(config: AiConfig): Promise<string> {
  const payload = await post(config, {
    model: config.model,
    messages: [{ role: 'user', content: 'فقط بنویس: آماده' }],
    max_tokens: 512,
  });
  const reply = payload.choices?.[0]?.message?.content || '';
  return reply.trim() || 'پاسخ خالی برگشت، اما اتصال برقرار شد.';
}

/**
 * One-shot rewrite of a selection: no tools, no chat history, just the text.
 * Used by the note editor's "ask AI" action.
 */
export async function transformText(
  config: AiConfig,
  options: { text: string; instruction: string; signal?: AbortSignal }
): Promise<string> {
  const payload = await post(
    config,
    {
      model: config.model,
      temperature: 0.4,
      messages: [
        {
          role: 'system',
          content:
            'تو ویرایشگر متن هستی. فقط متن نهایی را برگردان: بدون توضیح، بدون نقل‌قول، بدون پیشگفتار. اگر متن فارسی است، پاسخ فارسی و راست‌به‌چپ باشد.',
        },
        { role: 'user', content: `${options.instruction}\n\n---\n${options.text}` },
      ],
    },
    options.signal
  );
  const content = payload.choices?.[0]?.message?.content ?? '';
  const clean = content.trim().replace(/^```[\s\S]*?\n|```$/g, '').trim();
  if (!clean) throw new Error('پاسخ خالی برگشت.');
  return clean;
}

export interface AssistantEntity {
  kind: 'task' | 'note' | 'project';
  id: string;
  title: string;
}

export interface AssistantStep {
  name: string;
  label: string;
  ok: boolean;
  summary: string;
  /** What the tool created or changed, so the chat can link straight to it. */
  entity?: AssistantEntity;
}

export interface AssistantResult {
  messages: AiMessage[];
  text: string;
  steps: AssistantStep[];
  /** Tokens the service reported for this turn; 0 when it reports nothing. */
  tokens: number;
}

const ENTITY_KIND: Record<string, AssistantEntity['kind'] | undefined> = {
  create_task: 'task',
  update_task: 'task',
  get_task: 'task',
  create_note: 'note',
  update_note: 'note',
  get_note: 'note',
  create_project: 'project',
  update_project: 'project',
  create_folder: 'project',
};

const describeStep = (
  name: string,
  outcome: unknown
): { summary: string; entity?: AssistantEntity } => {
  const result = outcome as { ok?: boolean; data?: Record<string, unknown>; error?: string };
  if (result?.ok === false) return { summary: result.error || 'انجام نشد' };
  const data = (result?.data ?? {}) as Record<string, unknown>;
  const kind = ENTITY_KIND[name];

  const created = data.created as { id?: string; title?: string } | undefined;
  if (created?.title) {
    return {
      summary: `ساخته شد: ${created.title}`,
      entity: kind && created.id ? { kind, id: created.id, title: created.title } : undefined,
    };
  }
  const updated = data.updated as { id?: string; title?: string } | undefined;
  if (updated?.title) {
    return {
      summary: `به‌روز شد: ${updated.title}`,
      entity: kind && updated.id ? { kind, id: updated.id, title: updated.title } : undefined,
    };
  }
  const linked = data.linked_note as { id?: string; title?: string } | undefined;
  if (linked?.title) return { summary: `به این یادداشت وصل شد: ${linked.title}` };
  if (typeof data.count === 'number') return { summary: `${data.count} مورد` };
  if (Array.isArray(data.tasks)) return { summary: `${data.tasks.length} کار` };
  if (Array.isArray(data.notes)) return { summary: `${data.notes.length} یادداشت` };
  if (Array.isArray(data.projects)) return { summary: `${data.projects.length} پروژه` };
  if (data.deleted) return { summary: 'حذف شد' };
  return { summary: 'انجام شد' };
};

/**
 * Only the newest exchanges go to the model; the rest of the conversation is
 * represented by the compact memory. Slicing starts on a user message so tool
 * calls and their results always travel together.
 */
const recentHistory = (messages: AiMessage[], keepUsers = 6): AiMessage[] => {
  const userIndexes = messages
    .map((message, index) => (message.role === 'user' ? index : -1))
    .filter((index) => index >= 0);
  if (userIndexes.length <= keepUsers) return messages;
  return messages.slice(userIndexes[userIndexes.length - keepUsers]);
};

/** Folds an old conversation into a short memory so the next turns stay cheap. */
export async function compressMemory(
  config: AiConfig,
  previous: string,
  transcript: string,
  signal?: AbortSignal
): Promise<string> {
  const payload = await post(
    config,
    {
      model: config.model,
      temperature: 0.2,
      max_tokens: 500,
      messages: [
        {
          role: 'system',
          content:
            'تو حافظهٔ دستیار را فشرده می‌کنی. فقط نکته‌هایی را نگه دار که در گفتگوهای بعدی به کار می‌آیند: ترجیح‌ها، تصمیم‌ها، پروژه‌های جاری، کارهای باز و نام‌های مهم. حداکثر ۱۰ خط کوتاه فارسی. بدون مقدمه، بدون شناسه، بدون مارک‌داون.',
        },
        {
          role: 'user',
          content: `حافظهٔ قبلی:\n${previous || '(خالی)'}\n\nگفتگوی تازه:\n${transcript}`,
        },
      ],
    },
    signal
  );
  const content = (payload.choices?.[0]?.message?.content ?? '').trim();
  if (!content) return previous;
  return content.slice(0, 1600);
}

export async function runAssistant(options: {
  config: AiConfig;
  messages: AiMessage[];
  userText: string;
  signal?: AbortSignal;
  onStep?: (step: AssistantStep) => void;
  /** Compact summary of earlier conversations, sent instead of their history. */
  memory?: string;
  /** Text the person selected in a note, which the request acts on. */
  context?: string;
}): Promise<AssistantResult> {
  const { config, userText, signal, onStep, memory, context } = options;
  const briefing = [
    memory ? `حافظهٔ فشرده از گفتگوهای قبلی (برای صرفه‌جویی در توکن):\n${memory}` : '',
    context
      ? `متنی که کاربر همین حالا در یادداشت انتخاب کرده (درخواستش را روی همین متن انجام بده):\n«${context}»`
      : '',
  ]
    .filter(Boolean)
    .join('\n\n');
  const conversation: AiMessage[] = [
    ...recentHistory(options.messages),
    { role: 'user', content: userText },
  ];
  const system = briefing ? `${systemPrompt()}\n\n${briefing}` : systemPrompt();
  const steps: AssistantStep[] = [];
  let tokens = 0;

  for (let round = 0; round < MAX_TOOL_ROUNDS; round += 1) {
    const payload = await post(
      config,
      {
        model: config.model,
        temperature: 0.3,
        tools: toolPayload(),
        tool_choice: 'auto',
        messages: [
          { role: 'system', content: system },
          ...conversation.map((message) => {
            if (message.role === 'tool') {
              return { role: 'tool', tool_call_id: message.tool_call_id, content: message.content };
            }
            if (message.role === 'assistant' && message.tool_calls?.length) {
              return {
                role: 'assistant',
                content: message.content ?? '',
                tool_calls: message.tool_calls,
              };
            }
            return { role: message.role, content: message.content ?? '' };
          }),
        ],
      },
      signal
    );

    tokens += payload.usage?.total_tokens ?? 0;

    const message = payload.choices?.[0]?.message;
    if (!message) throw new Error('پاسخ مدل خالی بود.');

    const toolCalls = message.tool_calls ?? [];
    if (!toolCalls.length) {
      const answer = (message.content || '').trim();
      conversation.push({ role: 'assistant', content: answer });
      return { messages: conversation, text: answer, steps, tokens };
    }

    conversation.push({
      role: 'assistant',
      content: message.content ?? null,
      tool_calls: toolCalls,
    });

    for (const call of toolCalls) {
      let args: unknown = {};
      try {
        args = call.function.arguments ? JSON.parse(call.function.arguments) : {};
      } catch {
        args = {};
      }
      const outcome = await runTool(call.function.name, args);
      const described = describeStep(call.function.name, outcome);
      const step: AssistantStep = {
        name: call.function.name,
        label: TOOL_LABELS[call.function.name] ?? call.function.name,
        ok: outcome.ok,
        summary: described.summary,
        entity: described.entity,
      };
      steps.push(step);
      onStep?.(step);
      conversation.push({
        role: 'tool',
        tool_call_id: call.id,
        content: JSON.stringify(outcome),
      });
    }
  }

  const fallback = 'این کار چند مرحله طول کشید و به سقف رسید. یک‌بار دقیق‌تر بپرس یا درخواست را کوچک‌تر کن.';
  conversation.push({ role: 'assistant', content: fallback });
  return { messages: conversation, text: fallback, steps, tokens };
}
