/**
 * Model access for the assistant: which service, which key, which model.
 * The app ships no key of its own, so this is always the user's own account.
 */

export type AiProviderId = 'google' | 'openai' | 'openrouter' | 'custom';

export interface AiProviderPreset {
  id: AiProviderId;
  label: string;
  baseUrl: string;
  model: string;
  hint: string;
  keyUrl?: string;
  free?: boolean;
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
    id: 'openrouter',
    label: 'OpenRouter',
    baseUrl: 'https://openrouter.ai/api/v1',
    model: 'google/gemini-2.5-flash',
    hint: 'یک کلید برای چند مدل مختلف.',
    keyUrl: 'https://openrouter.ai/keys',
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
}

const CONFIG_KEY = 'box:ai-config';

export const providerPreset = (id: AiProviderId): AiProviderPreset =>
  AI_PROVIDERS.find((item) => item.id === id) ?? AI_PROVIDERS[0];

export const defaultAiConfig = (provider: AiProviderId = 'google'): AiConfig => {
  const preset = providerPreset(provider);
  return { provider, apiKey: '', model: preset.model, baseUrl: preset.baseUrl };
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
    return {
      provider,
      apiKey: typeof parsed.apiKey === 'string' ? parsed.apiKey : '',
      model: typeof parsed.model === 'string' && parsed.model.trim() ? parsed.model : fallback.model,
      baseUrl:
        typeof parsed.baseUrl === 'string' && parsed.baseUrl.trim() ? parsed.baseUrl : fallback.baseUrl,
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
