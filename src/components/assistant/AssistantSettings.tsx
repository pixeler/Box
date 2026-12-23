import React, { useCallback, useEffect, useState } from 'react';
import {
  RiCheckLine,
  RiClipboardLine,
  RiExternalLinkLine,
  RiEyeLine,
  RiEyeOffLine,
  RiLinkM,
  RiRefreshLine,
  RiShieldCheckLine,
} from '@remixicon/react';
import { desktop, type McpStatus } from '@/lib/desktop';
import {
  AI_PROVIDERS,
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
  /** The first-run introduction shown above the key fields. */
  showIntro?: boolean;
}

const fieldClass =
  'h-9 w-full rounded-[8px] border border-border/80 bg-background/60 px-2.5 text-[12px] text-foreground outline-none transition-colors placeholder:text-subtle focus:border-foreground/30';

const labelClass = 'text-[11px] font-medium text-muted-foreground';

const emptyMcp: McpStatus = {
  available: false,
  enabled: false,
  running: false,
  port: null,
  url: null,
  token: null,
};

export const AssistantSettings: React.FC<AssistantSettingsProps> = ({ onSaved, showIntro }) => {
  const [config, setConfig] = useState<AiConfig>(() => loadAiConfig());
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

  const chooseProvider = (id: AiProviderId) => {
    const next = defaultAiConfig(id);
    setConfig((previous) => ({
      ...previous,
      provider: id,
      baseUrl: next.baseUrl,
      model: next.model,
      reasoningEffort: next.reasoningEffort,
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

  return (
    <div className="space-y-3" dir="rtl">
      {showIntro && (
        <div className="flex items-start gap-2.5 rounded-[10px] border border-border/70 bg-secondary/35 p-3 text-[11.5px] leading-relaxed text-muted-foreground">
          <RiShieldCheckLine className="mt-0.5 size-4 shrink-0 text-emerald-400" />
          <p>
            کلید فقط روی همین دستگاه ذخیره می‌شود و درخواست‌ها از طریق همین برنامه به سرویس مدل می‌روند.{' '}
            {preset.keyUrl && (
              <a
                className="inline-flex items-center gap-0.5 font-medium text-foreground underline decoration-foreground/30 underline-offset-2 hover:decoration-foreground"
                href={preset.keyUrl}
                target="_blank"
                rel="noreferrer"
              >
                دریافت کلید رایگان
                <RiExternalLinkLine className="size-3" />
              </a>
            )}
          </p>
        </div>
      )}

      <section className="space-y-3 rounded-[10px] border border-border/70 bg-secondary/20 p-3.5">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-[12.5px] font-semibold text-foreground">اتصال مدل</h3>
          <span
            className={cn(
              'inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[10.5px] font-medium',
              ready
                ? 'bg-emerald-500/15 text-emerald-400'
                : 'bg-secondary/80 text-muted-foreground'
            )}
          >
            <span
              className={cn(
                'size-1.5 rounded-full',
                ready ? 'bg-emerald-400' : 'bg-muted-foreground/50'
              )}
            />
            {ready ? 'آماده' : 'تنظیم نشده'}
          </span>
        </div>

        <div className="space-y-1.5">
          <span className={labelClass}>سرویس‌دهنده</span>
          <div className="grid grid-cols-2 gap-1.5">
            {AI_PROVIDERS.map((provider) => {
              const active = config.provider === provider.id;
              return (
                <button
                  key={provider.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => chooseProvider(provider.id)}
                  className={cn(
                    'flex h-8 items-center justify-center rounded-[7px] border px-2 text-[11.5px] font-medium transition-colors',
                    active
                      ? 'border-border bg-secondary text-foreground'
                      : 'border-border/50 bg-background/35 text-muted-foreground hover:bg-secondary/50 hover:text-foreground'
                  )}
                >
                  <span className="truncate">{provider.label}</span>
                </button>
              );
            })}
          </div>
          <p className="text-[10.5px] leading-relaxed text-subtle">
            {preset.hint}
            {preset.keyUrl && (
              <>
                {' · '}
                <a
                  href={preset.keyUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-0.5 font-medium text-foreground/85 hover:text-foreground hover:underline"
                >
                  گرفتن کلید
                  <RiExternalLinkLine className="size-2.5" />
                </a>
              </>
            )}
          </p>
        </div>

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
                className="flex size-9 shrink-0 items-center justify-center rounded-[8px] border border-border/80 bg-background/50 text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
                aria-label={showKey ? 'پنهان کردن کلید' : 'نمایش کلید'}
              >
                {showKey ? <RiEyeOffLine className="size-4" /> : <RiEyeLine className="size-4" />}
              </button>
            </Tooltip>
          </div>
        </label>

        <div className="grid grid-cols-1 gap-2.5">
          <label className="block space-y-1.5">
            <span className={labelClass}>نام مدل</span>
            <input
              value={config.model}
              onChange={(event) => update('model', event.target.value)}
              dir="ltr"
              placeholder="gemini-2.5-flash"
              spellCheck={false}
              className={cn(fieldClass, 'font-mono text-[11.5px]')}
            />
          </label>

          {preset.fixedBaseUrl ? (
            <p className="text-[10.5px] leading-relaxed text-subtle">
              آدرس پایه خودکار تنظیم می‌شود؛ فقط کلید و نام مدل را وارد کن.
            </p>
          ) : (
            <label className="block space-y-1.5">
              <span className={labelClass}>آدرس پایه (Base URL)</span>
              <input
                value={config.baseUrl}
                onChange={(event) => update('baseUrl', event.target.value)}
                dir="ltr"
                placeholder="https://generativelanguage.googleapis.com/v1beta/openai"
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
                      'flex h-8 items-center justify-center rounded-[7px] border px-2 text-[11.5px] font-medium transition-colors',
                      active
                        ? 'border-border bg-secondary text-foreground'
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
                      'flex h-8 items-center justify-center rounded-[7px] border px-2 text-[11.5px] font-medium transition-colors',
                      active
                        ? 'border-border bg-secondary text-foreground'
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

        <div className="flex flex-wrap items-center gap-1.5 pt-1">
          <button
            type="button"
            onClick={handleSave}
            className="flex h-8 items-center justify-center rounded-[7px] bg-primary px-3.5 text-[11.5px] font-semibold text-primary-foreground transition-opacity hover:opacity-90"
          >
            ذخیره
          </button>
          <button
            type="button"
            onClick={handleTest}
            disabled={testing}
            className="flex h-8 items-center justify-center rounded-[7px] border border-border/80 bg-secondary/60 px-3 text-[11.5px] font-medium text-foreground transition-colors hover:bg-secondary disabled:opacity-50"
          >
            {testing ? 'در حال تست…' : 'تست اتصال'}
          </button>
          <button
            type="button"
            onClick={() => {
              setConfig(defaultAiConfig(config.provider));
              setTestNote(null);
            }}
            className="ms-auto h-8 rounded-[7px] px-2 text-[11px] font-medium text-subtle transition-colors hover:bg-secondary/50 hover:text-foreground"
          >
            پیش‌فرض
          </button>
        </div>

        {testNote && (
          <p
            className={cn(
              'flex items-start gap-1.5 rounded-[8px] border px-2.5 py-2 text-[11px] leading-relaxed',
              testNote.tone === 'ok'
                ? 'border-emerald-500/25 bg-emerald-500/10 text-emerald-400'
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
      </section>

      <section className="space-y-3 rounded-[10px] border border-border/70 bg-secondary/20 p-3.5">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-[12.5px] font-semibold text-foreground">اتصال MCP</h3>
            <p className="mt-0.5 text-[10.5px] leading-relaxed text-subtle">
              اتصال مستقیم Claude Desktop، Cursor و کلاینت‌های MCP به داده‌های جعبه
            </p>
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
          <p className="rounded-[8px] border border-border/50 bg-background/40 px-2.5 py-2 text-[10.5px] leading-relaxed text-subtle">
            سرور MCP در نسخهٔ دسکتاپ (ویندوز، مک، لینوکس) در دسترس است.
          </p>
        ) : (
          <>
            <div className="flex items-center gap-2 text-[11px]">
              <span
                className={cn(
                  'size-2 rounded-full',
                  mcp.running ? 'bg-emerald-400' : 'bg-muted-foreground/40'
                )}
              />
              <span className="font-medium text-foreground">
                {mcp.running ? 'در حال اجرا' : mcp.enabled ? 'اجرا نشد' : 'خاموش'}
              </span>
              {mcp.url && (
                <span dir="ltr" className="truncate font-mono text-[10px] text-subtle">
                  {mcp.url}
                </span>
              )}
            </div>
            {mcp.error && <p className="text-[10.5px] text-destructive">{mcp.error}</p>}

            <label className="block space-y-1.5">
              <span className={labelClass}>توکن دسترسی</span>
              <div className="flex gap-1.5">
                <input
                  readOnly
                  value={mcp.token ?? ''}
                  dir="ltr"
                  className={cn(fieldClass, 'font-mono text-[10.5px]')}
                  onFocus={(event) => event.currentTarget.select()}
                />
                <Tooltip content="کپی توکن" side="top">
                  <button
                    type="button"
                    onClick={() => copy('token')}
                    className="flex size-9 shrink-0 items-center justify-center rounded-[8px] border border-border/80 bg-background/50 text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
                    aria-label="کپی توکن"
                  >
                    {copied === 'token' ? (
                      <RiCheckLine className="size-4 text-emerald-400" />
                    ) : (
                      <RiClipboardLine className="size-4" />
                    )}
                  </button>
                </Tooltip>
                <Tooltip content="ساخت توکن تازه" side="top">
                  <button
                    type="button"
                    onClick={rotateToken}
                    className="flex size-9 shrink-0 items-center justify-center rounded-[8px] border border-border/80 bg-background/50 text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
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
                  <span className={labelClass}>تنظیم آماده برای کلاینت</span>
                  <button
                    type="button"
                    onClick={() => copy('snippet')}
                    className="inline-flex items-center gap-1 rounded-[5px] px-1.5 py-0.5 text-[10.5px] font-medium text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
                  >
                    {copied === 'snippet' ? (
                      <RiCheckLine className="size-3 text-emerald-400" />
                    ) : (
                      <RiClipboardLine className="size-3" />
                    )}
                    کپی
                  </button>
                </div>
                <pre
                  dir="ltr"
                  className="max-h-40 overflow-auto rounded-[8px] border border-border/60 bg-background/60 p-2.5 text-left font-mono text-[10px] leading-relaxed text-foreground/90"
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
