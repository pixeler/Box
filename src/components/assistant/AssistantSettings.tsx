import React, { useCallback, useEffect, useState } from 'react';
import {
  RiArrowLeftSLine,
  RiArrowRightSLine,
  RiCheckLine,
  RiClipboardLine,
  RiCpuLine,
  RiExternalLinkLine,
  RiEyeLine,
  RiEyeOffLine,
  RiLinkM,
  RiRefreshLine,
  RiServerLine,
  RiSparkling2Line,
} from '@remixicon/react';
import { desktop, type McpStatus } from '@/lib/desktop';
import {
  AI_PROVIDERS,
  clearAiConfig,
  defaultAiConfig,
  isAiConfigured,
  loadAiConfig,
  providerPreset,
  saveAiConfig,
  type AiConfig,
  type AiProviderId,
} from '@/lib/ai/config';
import { testAssistantConnection } from '@/lib/ai/client';
import { toast } from '@/lib/toast';
import { cn } from '@/lib/utils';
import { Switch } from '@/components/ui/switch';
import { Tooltip } from '@/components/ui/tooltip';

interface AssistantSettingsProps {
  onSaved?: (config: AiConfig) => void;
  /** Opens directly into AI Assistant config (used by inline onboarding/dock). */
  showIntro?: boolean;
}

type ConnectionsSubView = 'hub' | 'assistant' | 'mcp';

const fieldClass =
  'h-9 w-full rounded-[9px] border border-border/80 bg-background/70 px-3 text-[12px] text-foreground outline-none transition-colors placeholder:text-subtle focus:border-primary/60';

const labelClass = 'text-[11.5px] font-medium text-muted-foreground';

const emptyMcp: McpStatus = {
  available: false,
  enabled: false,
  running: false,
  port: null,
  url: null,
  token: null,
};

export const AssistantSettings: React.FC<AssistantSettingsProps> = ({ onSaved, showIntro }) => {
  const [subView, setSubView] = useState<ConnectionsSubView>(showIntro ? 'assistant' : 'hub');
  const [config, setConfig] = useState<AiConfig>(() => loadAiConfig());
  const [enabledProvider, setEnabledProvider] = useState<AiProviderId | null>(() => {
    const initial = loadAiConfig();
    return initial.apiKey.trim() ? initial.provider : null;
  });
  const [showKey, setShowKey] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testNote, setTestNote] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);
  const [mcp, setMcp] = useState<McpStatus>(emptyMcp);
  const [copied, setCopied] = useState<'token' | 'snippet' | null>(null);

  const preset = providerPreset(config.provider);
  const ready = isAiConfigured(config);
  const mcpSupported = Boolean(desktop?.mcp);

  useEffect(() => {
    const bridge = desktop?.mcp;
    if (!bridge) return;
    bridge.getStatus().then(setMcp).catch(() => setMcp({ ...emptyMcp }));
  }, []);

  const update = useCallback(<K extends keyof AiConfig>(key: K, value: AiConfig[K]) => {
    setConfig((previous) => ({ ...previous, [key]: value }));
    setTestNote(null);
  }, []);

  const toggleProvider = (id: AiProviderId, nextOn: boolean) => {
    if (!nextOn) {
      if (enabledProvider === id) {
        setEnabledProvider(null);
        clearAiConfig();
        setTestNote(null);
        toast.show('اتصال دستیار غیرفعال شد');
      }
      return;
    }
    const next = defaultAiConfig(id);
    setEnabledProvider(id);
    setConfig((previous) => ({
      provider: id,
      apiKey: previous.provider === id ? previous.apiKey : '',
      baseUrl: previous.provider === id && previous.baseUrl ? previous.baseUrl : next.baseUrl,
      model: previous.provider === id && previous.model ? previous.model : next.model,
      reasoningEffort:
        previous.provider === id ? previous.reasoningEffort : next.reasoningEffort,
    }));
    setTestNote(null);
  };

  const handleSave = () => {
    if (!ready) {
      toast.error('کلید API، نام مدل و آدرس پایه را کامل کن');
      return;
    }
    saveAiConfig(config);
    toast.show('تنظیمات دستیار ذخیره شد');
    onSaved?.(config);
  };

  const handleTest = async () => {
    if (!ready) {
      setTestNote({ tone: 'error', text: 'اول کلید API را وارد کن.' });
      return;
    }
    setTesting(true);
    setTestNote(null);
    try {
      const reply = await testAssistantConnection(config);
      setTestNote({ tone: 'ok', text: `اتصال برقرار است · ${reply.slice(0, 56)}` });
    } catch (error) {
      setTestNote({
        tone: 'error',
        text: error instanceof Error ? error.message : 'اتصال برقرار نشد.',
      });
    } finally {
      setTesting(false);
    }
  };

  const copy = async (kind: 'token' | 'snippet') => {
    const value = kind === 'token' ? mcp.token : snippet;
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      setCopied(kind);
      window.setTimeout(() => setCopied(null), 1600);
      toast.show('کپی شد');
    } catch {
      toast.error('کپی نشد؛ دستی انتخاب کن');
    }
  };

  const toggleMcp = async () => {
    const bridge = desktop?.mcp;
    if (!bridge) return;
    const next = await bridge.setEnabled(!mcp.enabled);
    setMcp(next);
    toast.show(next.running ? 'سرور MCP روشن شد' : 'سرور MCP خاموش شد');
  };

  const rotateToken = async () => {
    const bridge = desktop?.mcp;
    if (!bridge) return;
    setMcp(await bridge.rotateToken());
    toast.show('توکن تازه ساخته شد؛ کلاینت‌ها را به‌روز کن');
  };

  const snippet = mcp.url
    ? JSON.stringify(
        {
          mcpServers: {
            box: {
              type: 'http',
              url: mcp.url,
              headers: { Authorization: `Bearer ${mcp.token ?? ''}` },
            },
          },
        },
        null,
        2
      )
    : null;

  // 1. Hub View — Two clean Woday-inspired cards: AI Assistant & MCP Server
  if (subView === 'hub') {
    return (
      <div className="space-y-3" dir="rtl">
        <button
          type="button"
          onClick={() => setSubView('assistant')}
          className="group flex w-full items-start gap-3.5 rounded-2xl border border-border/65 bg-card/75 p-4 text-right transition-all hover:border-foreground/20 hover:bg-card cursor-pointer"
        >
          <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/12 text-primary">
            <RiSparkling2Line className="size-5" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-[14px] font-semibold text-foreground">دستیار هوش مصنوعی (AI Assistant)</div>
            <p className="mt-1 text-[12px] leading-5 text-muted-foreground">
              گفتگو با کارها، یادداشت‌ها و تقویم؛ اتصال مستقیم با کلید OpenAI، Gemini، Grok، Claude یا OpenRouter.
            </p>
            <div className="mt-2.5 flex items-center gap-1.5 text-[11.5px] font-medium">
              <span
                className={cn(
                  'size-2 rounded-full',
                  ready ? 'bg-emerald-500' : 'bg-muted-foreground/45'
                )}
              />
              <span className={ready ? 'text-emerald-600 dark:text-emerald-400' : 'text-muted-foreground'}>
                {ready ? `متصل · ${preset.label} (${config.model})` : 'تنظیم‌نشده'}
              </span>
            </div>
          </div>
          <RiArrowLeftSLine className="mt-1 size-4 shrink-0 text-muted-foreground/60 transition-transform group-hover:-translate-x-0.5 group-hover:text-foreground" />
        </button>

        <button
          type="button"
          onClick={() => setSubView('mcp')}
          className="group flex w-full items-start gap-3.5 rounded-2xl border border-border/65 bg-card/75 p-4 text-right transition-all hover:border-foreground/20 hover:bg-card cursor-pointer"
        >
          <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-amber-500/12 text-amber-600 dark:text-amber-400">
            <RiServerLine className="size-5" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-[14px] font-semibold text-foreground">سرور MCP (MCP Server)</div>
            <p className="mt-1 text-[12px] leading-5 text-muted-foreground">
              اجازه بده اپلیکیشن‌های بیرونی مثل Claude Desktop، Cursor یا Antigravity از طریق اتصال محلی داده‌هایت را بخوانند و به‌روز کنند.
            </p>
            <div className="mt-2.5 flex items-center gap-1.5 text-[11.5px] font-medium">
              <span
                className={cn(
                  'size-2 rounded-full',
                  mcp.running ? 'bg-emerald-500' : 'bg-muted-foreground/45'
                )}
              />
              <span className={mcp.running ? 'text-emerald-600 dark:text-emerald-400' : 'text-muted-foreground'}>
                {!mcpSupported
                  ? 'در دسترس در نسخه دسکتاپ'
                  : mcp.running
                  ? `روشن · پورت ${mcp.port ?? ''}`
                  : 'خاموش'}
              </span>
            </div>
          </div>
          <RiArrowLeftSLine className="mt-1 size-4 shrink-0 text-muted-foreground/60 transition-transform group-hover:-translate-x-0.5 group-hover:text-foreground" />
        </button>
      </div>
    );
  }

  // 2. AI Assistant Sub-View — Woday-style per-provider toggle cards
  if (subView === 'assistant') {
    return (
      <div className="space-y-3" dir="rtl">
        {!showIntro && (
          <button
            type="button"
            onClick={() => setSubView('hub')}
            className="inline-flex items-center gap-1 rounded-lg px-1.5 py-1 text-[12px] font-medium text-muted-foreground transition-colors hover:bg-secondary/70 hover:text-foreground cursor-pointer"
          >
            <RiArrowRightSLine className="size-4" />
            <span>دستیار هوش مصنوعی</span>
          </button>
        )}

        <div className="space-y-2.5">
          {AI_PROVIDERS.map((provider) => {
            const isActive = enabledProvider === provider.id;
            return (
              <div
                key={provider.id}
                className={cn(
                  'overflow-hidden rounded-2xl border transition-colors',
                  isActive
                    ? 'border-primary/45 bg-card/85'
                    : 'border-border/65 bg-card/60'
                )}
              >
                <div className="flex items-start justify-between gap-3 p-4">
                  <div className="flex min-w-0 items-start gap-3">
                    <div
                      className={cn(
                        'flex size-9 shrink-0 items-center justify-center rounded-xl',
                        isActive
                          ? 'bg-primary/15 text-primary'
                          : 'bg-secondary/80 text-muted-foreground'
                      )}
                    >
                      <RiCpuLine className="size-4.5" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-[13.5px] font-semibold text-foreground">
                          {provider.label}
                        </span>
                        {provider.free && (
                          <span className="rounded-full bg-emerald-500/12 px-2 py-0.5 text-[10px] font-medium text-emerald-600 dark:text-emerald-400">
                            سطح رایگان
                          </span>
                        )}
                      </div>
                      <p className="mt-1 text-[11.5px] leading-5 text-muted-foreground">
                        {provider.hint}{' '}
                        {provider.keyUrl && (
                          <a
                            href={provider.keyUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-0.5 font-medium text-primary hover:underline"
                          >
                            دریافت کلید
                            <RiExternalLinkLine className="size-3" />
                          </a>
                        )}
                      </p>
                    </div>
                  </div>
                  <Switch
                    checked={isActive}
                    onChange={(nextOn) => toggleProvider(provider.id, nextOn)}
                    label={`فعال‌سازی ${provider.label}`}
                    size="sm"
                  />
                </div>

                {isActive && (
                  <div className="space-y-3 border-t border-border/50 bg-background/40 px-4 pb-4 pt-3">
                    <label className="block space-y-1.5">
                      <span className={labelClass}>کلید API</span>
                      <div className="flex gap-1.5">
                        <input
                          value={config.apiKey}
                          onChange={(event) => update('apiKey', event.target.value)}
                          type={showKey ? 'text' : 'password'}
                          dir="ltr"
                          placeholder="AIza… یا sk-…"
                          autoComplete="off"
                          spellCheck={false}
                          className={cn(fieldClass, 'font-mono text-[11.5px]')}
                        />
                        <Tooltip content={showKey ? 'پنهان کردن' : 'نمایش کلید'} side="top">
                          <button
                            type="button"
                            onClick={() => setShowKey((value) => !value)}
                            className="flex size-9 shrink-0 items-center justify-center rounded-[9px] border border-border/80 bg-background/60 text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground cursor-pointer"
                            aria-label={showKey ? 'پنهان کردن کلید' : 'نمایش کلید'}
                          >
                            {showKey ? <RiEyeOffLine className="size-4" /> : <RiEyeLine className="size-4" />}
                          </button>
                        </Tooltip>
                      </div>
                    </label>

                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      <label className="block space-y-1.5">
                        <span className={labelClass}>نام مدل</span>
                        <input
                          value={config.model}
                          onChange={(event) => update('model', event.target.value)}
                          dir="ltr"
                          placeholder={provider.model || 'model-name'}
                          spellCheck={false}
                          className={cn(fieldClass, 'font-mono text-[11.5px]')}
                        />
                      </label>

                      {provider.fixedBaseUrl ? (
                        <div className="flex flex-col justify-end pb-1">
                          <span className={labelClass}>آدرس پایه (Base URL)</span>
                          <p className="mt-1.5 text-[11px] leading-relaxed text-subtle">
                            خودکار تنظیم می‌شود
                          </p>
                        </div>
                      ) : (
                        <label className="block space-y-1.5">
                          <span className={labelClass}>آدرس پایه (Base URL)</span>
                          <input
                            value={config.baseUrl}
                            onChange={(event) => update('baseUrl', event.target.value)}
                            dir="ltr"
                            placeholder={provider.baseUrl || 'https://api.example.com/v1'}
                            spellCheck={false}
                            className={cn(fieldClass, 'font-mono text-[11px]')}
                          />
                        </label>
                      )}
                    </div>

                    <div className="space-y-1.5">
                      <span className={labelClass}>سطح تفکر</span>
                      {/opencode\.ai/i.test(config.baseUrl) ? (
                        <div className="grid grid-cols-3 gap-1.5">
                          {(
                            [
                              ['low', 'کم'],
                              ['high', 'زیاد'],
                              ['max', 'حداکثر'],
                            ] as const
                          ).map(([value, label]) => {
                            const active = (config.reasoningEffort ?? 'max') === value;
                            return (
                              <button
                                key={value}
                                type="button"
                                aria-pressed={active}
                                onClick={() => update('reasoningEffort', value)}
                                className={cn(
                                  'flex h-8 items-center justify-center rounded-[7px] border px-2 text-[11.5px] font-medium transition-colors cursor-pointer',
                                  active
                                    ? 'border-primary/50 bg-primary/10 text-foreground'
                                    : 'border-border/50 bg-background/35 text-muted-foreground hover:bg-secondary/50 hover:text-foreground'
                                )}
                              >
                                {label}
                              </button>
                            );
                          })}
                        </div>
                      ) : (
                        <div className="grid grid-cols-4 gap-1.5">
                          {(
                            [
                              [undefined, 'پیش‌فرض'],
                              ['low', 'کم'],
                              ['medium', 'متوسط'],
                              ['high', 'زیاد'],
                            ] as const
                          ).map(([value, label]) => {
                            const active = config.reasoningEffort === value;
                            return (
                              <button
                                key={label}
                                type="button"
                                aria-pressed={active}
                                onClick={() => update('reasoningEffort', value)}
                                className={cn(
                                  'flex h-8 items-center justify-center rounded-[7px] border px-2 text-[11.5px] font-medium transition-colors cursor-pointer',
                                  active
                                    ? 'border-primary/50 bg-primary/10 text-foreground'
                                    : 'border-border/50 bg-background/35 text-muted-foreground hover:bg-secondary/50 hover:text-foreground'
                                )}
                              >
                                {label}
                              </button>
                            );
                          })}
                        </div>
                      )}
                      <p className="text-[10.5px] leading-relaxed text-subtle">
                        برای مدل‌های استدلالی (مثل o3، Gemini، Claude و OpenCode)؛ برای مدل‌های عادی روی «پیش‌فرض» بگذار.
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={handleSave}
                        className="flex h-8.5 items-center justify-center rounded-lg bg-primary px-4 text-[12px] font-semibold text-primary-foreground transition-opacity hover:opacity-90 cursor-pointer"
                      >
                        ذخیره
                      </button>
                      <button
                        type="button"
                        onClick={handleTest}
                        disabled={testing}
                        className="flex h-8.5 items-center justify-center rounded-lg border border-border/80 bg-secondary/60 px-3.5 text-[12px] font-medium text-foreground transition-colors hover:bg-secondary disabled:opacity-50 cursor-pointer"
                      >
                        {testing ? 'در حال تست…' : 'تست اتصال'}
                      </button>
                    </div>

                    {testNote && (
                      <p
                        className={cn(
                          'flex items-start gap-1.5 rounded-xl border px-3 py-2 text-[11.5px] leading-relaxed',
                          testNote.tone === 'ok'
                            ? 'border-emerald-500/25 bg-emerald-500/10 text-emerald-500'
                            : 'border-destructive/25 bg-destructive/10 text-destructive'
                        )}
                      >
                        {testNote.tone === 'ok' ? (
                          <RiCheckLine className="mt-0.5 size-3.5 shrink-0" />
                        ) : (
                          <RiLinkM className="mt-0.5 size-3.5 shrink-0" />
                        )}
                        {testNote.text}
                      </p>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  // 3. MCP Server Sub-View
  return (
    <div className="space-y-3.5" dir="rtl">
      <button
        type="button"
        onClick={() => setSubView('hub')}
        className="inline-flex items-center gap-1 rounded-lg px-1.5 py-1 text-[12px] font-medium text-muted-foreground transition-colors hover:bg-secondary/70 hover:text-foreground cursor-pointer"
      >
        <RiArrowRightSLine className="size-4" />
        <span>سرور MCP</span>
      </button>

      <section className="space-y-3.5 rounded-2xl border border-border/65 bg-card/70 p-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-amber-500/12 text-amber-600 dark:text-amber-400">
              <RiServerLine className="size-4.5" />
            </div>
            <div>
              <h3 className="text-[13px] font-semibold text-foreground">اتصال محلی MCP</h3>
              <p className="mt-0.5 text-[11.5px] leading-relaxed text-muted-foreground">
                اتصال مستقیم Claude Desktop، Cursor و کلاینت‌های MCP به داده‌های جعبه
              </p>
            </div>
          </div>
          <Switch
            checked={mcp.enabled}
            onChange={toggleMcp}
            label="روشن کردن سرور MCP"
            disabled={!mcpSupported}
            size="sm"
          />
        </div>

        {!mcpSupported ? (
          <p className="rounded-xl border border-border/60 bg-background/50 px-3 py-2.5 text-[11.5px] leading-relaxed text-muted-foreground">
            سرور MCP فقط در نسخهٔ دسکتاپ (ویندوز، مک، لینوکس) اجرا می‌شود تا اپلیکیشن‌های محلی بتوانند به پایگاه دادهٔ همین دستگاه متصل شوند.
          </p>
        ) : (
          <>
            <div className="flex items-center gap-2 rounded-xl border border-border/50 bg-background/40 px-3 py-2 text-[11.5px]">
              <span
                className={cn(
                  'size-2 rounded-full',
                  mcp.running ? 'bg-emerald-500' : 'bg-muted-foreground/40'
                )}
              />
              <span className="font-medium text-foreground">
                {mcp.running ? 'در حال اجرا' : mcp.enabled ? 'اجرا نشد' : 'خاموش'}
              </span>
              {mcp.url && (
                <span dir="ltr" className="ms-auto truncate font-mono text-[10.5px] text-muted-foreground">
                  {mcp.url}
                </span>
              )}
            </div>
            {mcp.error && <p className="text-[11px] text-destructive">{mcp.error}</p>}

            <label className="block space-y-1.5">
              <span className={labelClass}>توکن دسترسی (Access Token)</span>
              <div className="flex gap-1.5">
                <input
                  readOnly
                  value={mcp.token ?? ''}
                  dir="ltr"
                  className={cn(fieldClass, 'font-mono text-[11px]')}
                  onFocus={(event) => event.currentTarget.select()}
                />
                <Tooltip content="کپی توکن" side="top">
                  <button
                    type="button"
                    onClick={() => copy('token')}
                    className="flex size-9 shrink-0 items-center justify-center rounded-[9px] border border-border/80 bg-background/60 text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground cursor-pointer"
                    aria-label="کپی توکن"
                  >
                    {copied === 'token' ? (
                      <RiCheckLine className="size-4 text-emerald-500" />
                    ) : (
                      <RiClipboardLine className="size-4" />
                    )}
                  </button>
                </Tooltip>
                <Tooltip content="ساخت توکن تازه" side="top">
                  <button
                    type="button"
                    onClick={rotateToken}
                    className="flex size-9 shrink-0 items-center justify-center rounded-[9px] border border-border/80 bg-background/60 text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground cursor-pointer"
                    aria-label="ساخت توکن تازه"
                  >
                    <RiRefreshLine className="size-4" />
                  </button>
                </Tooltip>
              </div>
            </label>

            {snippet && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className={labelClass}>پیکربندی آماده برای کلاینت‌ها</span>
                  <button
                    type="button"
                    onClick={() => copy('snippet')}
                    className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground cursor-pointer"
                  >
                    {copied === 'snippet' ? (
                      <RiCheckLine className="size-3.5 text-emerald-500" />
                    ) : (
                      <RiClipboardLine className="size-3.5" />
                    )}
                    کپی JSON
                  </button>
                </div>
                <pre
                  dir="ltr"
                  className="max-h-44 overflow-auto rounded-xl border border-border/60 bg-background/65 p-3 text-left font-mono text-[10.5px] leading-relaxed text-foreground/90"
                >
                  {snippet}
                </pre>
              </div>
            )}
          </>
        )}
      </section>
    </div>
  );
};
