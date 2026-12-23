/**
 * Model access for the assistant: which service, which key, which model.
 * The app ships no key of its own, so this is always the user's own account.
 */

export type AiProviderId =
  | 'google'
  | 'openai'
  | 'anthropic'
  | 'openrouter'
  | 'opencode'
  | 'opencode-go'
  | 'custom';

export type AiReasoningEffort = 'low' | 'medium' | 'high' | 'max';

export interface AiProviderPreset {
  id: AiProviderId;
  label: string;
  baseUrl: string;
  model: string;
  hint: string;
  keyUrl?: string;
  free?: boolean;
  /** The service has one endpoint; showing an editable URL only invites typos. */
  fixedBaseUrl?: boolean;
}

export const AI_PROVIDERS: AiProviderPreset[] = [
  {
    id: 'google',
    label: 'Google — Gemini',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta',
    model: 'gemini-3.5-flash-lite',
    hint: 'سطح رایگان دارد؛ حساب Google و سهمیهٔ روزانه کافی است.',
    keyUrl: 'https://aistudio.google.com/app/apikey',
    free: true,
  },
  {
    id: 'openai',
    label: 'OpenAI',
    baseUrl: 'https://api.openai.com/v1',
    model: 'gpt-4o-mini',
    hint: 'کلید از پنل OpenAI؛ مصرف از اعتبار حساب خودت کم می‌شود.',
    keyUrl: 'https://platform.openai.com/api-keys',
  },
  {
    id: 'anthropic',
    label: 'Anthropic — Claude',
    baseUrl: 'https://api.anthropic.com/v1',
    model: 'claude-sonnet-4-5',
    hint: 'کلید از کنسول Anthropic؛ از مسیر سازگار با OpenAI استفاده می‌کند.',
    keyUrl: 'https://console.anthropic.com/settings/keys',
  },
  {
    id: 'openrouter',
    label: 'OpenRouter',
    baseUrl: 'https://openrouter.ai/api/v1',
    model: 'google/gemini-2.5-flash',
    hint: 'یک کلید برای چند مدل مختلف.',
    keyUrl: 'https://openrouter.ai/keys',
  },
  {
    id: 'opencode',
    label: 'OpenCode',
    baseUrl: 'https://opencode.ai/inference/openai/v1',
    model: 'deepseek-v4.1-flash',
    hint: 'پرداخت مستقیم از اعتبار کنسول OpenCode؛ کلید را از کنسول بساز.',
    keyUrl: 'https://opencode.ai/console',
    fixedBaseUrl: true,
  },
  {
    id: 'opencode-go',
    label: 'OpenCode Go',
    baseUrl: 'https://opencode.ai/inference/go/openai/v1',
    model: 'deepseek-v4.1-flash',
    hint: 'با اشتراک Go؛ همان کلید کنسول با اشتراک فعال کار می‌کند.',
    keyUrl: 'https://opencode.ai/console',
    fixedBaseUrl: true,
  },
  {
    id: 'custom',
    label: 'سرویس سازگار با OpenAI',
    baseUrl: '',
    model: '',
    hint: 'هر سرویسی که مسیر /chat/completions دارد: Ollama، LM Studio، vLLM و…',
  },
];

export interface AiConfig {
  provider: AiProviderId;
  apiKey: string;
  model: string;
  baseUrl: string;
  /** Thinking budget for reasoning-capable models; omitted when unset. */
  reasoningEffort?: AiReasoningEffort;
}

const CONFIG_KEY = 'box:ai-config';

export const providerPreset = (id: AiProviderId): AiProviderPreset =>
  AI_PROVIDERS.find((item) => item.id === id) ?? AI_PROVIDERS[0];

export const defaultAiConfig = (provider: AiProviderId = 'google'): AiConfig => {
  const preset = providerPreset(provider);
  return {
    provider,
    apiKey: '',
    model: preset.model,
    baseUrl: preset.baseUrl,
    reasoningEffort: provider === 'opencode' || provider === 'opencode-go' ? 'max' : undefined,
  };
};

export const isAiConfigured = (config: AiConfig): boolean =>
  Boolean(config.apiKey.trim() && config.model.trim() && config.baseUrl.trim());

export const loadAiConfig = (): AiConfig => {
  if (typeof localStorage === 'undefined') return defaultAiConfig();
  try {
    const raw = localStorage.getItem(CONFIG_KEY);
    if (!raw) return defaultAiConfig();
    const parsed = JSON.parse(raw) as Partial<AiConfig>;
    const provider: AiProviderId =
      parsed.provider && AI_PROVIDERS.some((item) => item.id === parsed.provider)
        ? (parsed.provider as AiProviderId)
        : 'google';
    const fallback = defaultAiConfig(provider);
    const baseUrl =
      typeof parsed.baseUrl === 'string' && parsed.baseUrl.trim() ? parsed.baseUrl : fallback.baseUrl;
    // A saved OpenCode config without the field still gets the model's best
    // thinking budget; picking another level in settings overrides it.
    const reasoningEffort: AiReasoningEffort | undefined =
      parsed.reasoningEffort === 'low' ||
      parsed.reasoningEffort === 'medium' ||
      parsed.reasoningEffort === 'high' ||
      parsed.reasoningEffort === 'max'
        ? parsed.reasoningEffort
        : /opencode\.ai/i.test(baseUrl)
          ? 'max'
          : undefined;
    return {
      provider,
      apiKey: typeof parsed.apiKey === 'string' ? parsed.apiKey : '',
      model: typeof parsed.model === 'string' && parsed.model.trim() ? parsed.model : fallback.model,
      baseUrl,
      reasoningEffort,
    };
  } catch {
    return defaultAiConfig();
  }
};

export const saveAiConfig = (config: AiConfig): void => {
  try {
    localStorage.setItem(CONFIG_KEY, JSON.stringify(config));
  } catch {
    /* Storage disabled: the key simply stops persisting. */
  }
};

export const clearAiConfig = (): void => {
  try {
    localStorage.removeItem(CONFIG_KEY);
  } catch {
    /* Storage disabled. */
  }
};
