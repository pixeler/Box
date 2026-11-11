import React, { useCallback, useEffect, useState } from 'react';
import {
  RiCheckLine,
  RiClipboardLine,
  RiExternalLinkLine,
  RiEyeLine,
  RiEyeOffLine,
  RiLinkM,
  RiRefreshLine,
  RiSparklingLine,
} from '@remixicon/react';
import { desktop, type McpStatus } from '@/lib/desktop';
import {
  AI_PROVIDERS,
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

interface AssistantSettingsProps {
  onSaved?: (config: AiConfig) => void;
  /** The first-run introduction shown above the key fields. */
  showIntro?: boolean;
}

const fieldClass =
  'w-full rounded-xl border border-border/70 bg-secondary/45 px-3 py-2 text-[12px] text-foreground outline-none transition-colors placeholder:text-muted-foreground/70 focus:border-primary/60 focus:ring-1 focus:ring-primary/30';

const labelClass = 'text-[11px] font-semibold text-foreground';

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
    const next = providerPreset(id);
    setConfig((previous) => ({
      ...previous,
      provider: id,
      baseUrl: next.baseUrl,
      model: next.model,
    }));
    setTestNote(null);
  };

  const handleSave = () => {
    if (!ready) {
      toast.show('کلید API، نام مدل و آدرس پایه را کامل کن');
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
      setTestNote({ tone: 'ok', text: `اتصال برقرار است. پاسخ مدل: ${reply.slice(0, 60)}` });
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
      toast.show('کپی نشد؛ دستی انتخاب کن');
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
        <div className="rounded-2xl border border-primary/25 bg-primary/5 p-3.5 text-[11.5px] leading-relaxed text-foreground">
          <p className="mb-1 flex items-center gap-1.5 text-[12px] font-bold">
            <RiSparklingLine className="size-4 text-primary" />
            دستیار باکس چه کارهایی می‌کند؟
          </p>
          <ul className="list-inside list-disc space-y-1 text-muted-foreground">
            <li>کارهای امروز و عقب‌افتاده‌ها را می‌بیند و برایت مرتب می‌کند.</li>
            <li>کار و یادداشت و پروژه می‌سازد، ویرایش و حذف می‌کند.</li>
            <li>برای یک هدف (مثلاً کمپین تبلیغاتی) برنامه می‌چیند و تسک‌ها را می‌سازد.</li>
          </ul>
          <p className="mt-2 text-muted-foreground">
            کلید مال خودت است و فقط روی همین دستگاه ذخیره می‌شود. ساده‌ترین راه:{' '}
            <a
              className="inline-flex items-center gap-1 font-semibold text-primary hover:underline"
              href={preset.keyUrl || 'https://aistudio.google.com/app/apikey'}
              target="_blank"
              rel="noreferrer"
            >
              گرفتن کلید رایگان Google AI Studio
              <RiExternalLinkLine className="size-3" />
            </a>
          </p>
        </div>
      )}

      <section className="space-y-3 rounded-2xl border border-border/60 bg-card/55 p-3.5">
        <div className="flex items-center justify-between">
          <h3 className="text-[12px] font-bold text-foreground">اتصال مدل</h3>
          <span
            className={cn(
              'rounded-full px-2 py-0.5 text-[10px] font-semibold',
              ready ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400' : 'bg-secondary text-muted-foreground'
            )}
          >
            {ready ? 'آماده' : 'تنظیم نشده'}
          </span>
        </div>

        <label className="block space-y-1.5">
          <span className={labelClass}>سرویس‌دهنده</span>
          <select
            value={config.provider}
            onChange={(event) => chooseProvider(event.target.value as AiProviderId)}
            className={fieldClass}
          >
            {AI_PROVIDERS.map((provider) => (
              <option key={provider.id} value={provider.id}>
                {provider.label}
              </option>
            ))}
          </select>
          <span className="block text-[10.5px] leading-relaxed text-muted-foreground">
            {preset.hint}
            {preset.keyUrl && (
              <>
                {' · '}
                <a
                  href={preset.keyUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-0.5 font-semibold text-primary hover:underline"
                >
                  گرفتن کلید
                  <RiExternalLinkLine className="size-2.5" />
                </a>
              </>
            )}
          </span>
        </label>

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
            <button
              type="button"
              onClick={() => setShowKey((value) => !value)}
              className="shrink-0 rounded-xl border border-border/70 px-2 text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
              aria-label={showKey ? 'پنهان کردن کلید' : 'نمایش کلید'}
            >
              {showKey ? <RiEyeOffLine className="size-4" /> : <RiEyeLine className="size-4" />}
            </button>
          </div>
          <span className="block text-[10px] text-muted-foreground">
            کلید فقط در همین مرورگر/دستگاه ذخیره می‌شود و هیچ‌جا ارسال نمی‌شود.
          </span>
        </label>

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

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={handleTest}
            disabled={testing}
            className="rounded-xl bg-secondary px-3 py-2 text-[11px] font-semibold text-foreground transition-colors hover:bg-secondary/70 disabled:opacity-50"
          >
            {testing ? 'در حال تست…' : 'تست اتصال'}
          </button>
          <button
            type="button"
            onClick={handleSave}
            className="rounded-xl bg-primary px-3.5 py-2 text-[11px] font-bold text-primary-foreground transition-opacity hover:opacity-90"
          >
            ذخیره
          </button>
          <button
            type="button"
            onClick={() => {
              const next = providerPreset(config.provider);
              setConfig({ provider: config.provider, apiKey: '', model: next.model, baseUrl: next.baseUrl });
              setTestNote(null);
            }}
            className="rounded-xl px-2.5 py-2 text-[11px] font-medium text-muted-foreground transition-colors hover:text-foreground"
          >
            بازگردانی پیش‌فرض
          </button>
        </div>

        {testNote && (
          <p
            className={cn(
              'flex items-start gap-1.5 rounded-xl p-2.5 text-[11px] leading-relaxed',
              testNote.tone === 'ok'
                ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                : 'bg-destructive/10 text-destructive'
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

      <section className="space-y-3 rounded-2xl border border-border/60 bg-card/55 p-3.5">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-[12px] font-bold text-foreground">اتصال MCP</h3>
            <p className="text-[10.5px] leading-relaxed text-muted-foreground">
              هر مدلی (Claude Desktop، Cursor، ChatGPT و…) با این آدرس به داده‌های باکس دسترسی می‌گیرد.
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={mcp.enabled}
            aria-label="روشن کردن سرور MCP"
            disabled={!mcpSupported}
            onClick={toggleMcp}
            className={cn(
              'relative h-6 w-11 shrink-0 rounded-full p-0.5 transition-colors disabled:opacity-40',
              mcp.enabled ? 'bg-primary' : 'bg-muted-foreground/30'
            )}
          >
            <span
              className={cn(
                'block size-5 rounded-full bg-primary-foreground shadow-md transition-transform',
                mcp.enabled ? '-translate-x-5' : 'translate-x-0'
              )}
            />
          </button>
        </div>

        {!mcpSupported ? (
          <p className="rounded-xl bg-secondary/50 p-2.5 text-[10.5px] leading-relaxed text-muted-foreground">
            سرور MCP فقط در نسخهٔ دسکتاپ (ویندوز، مک، لینوکس) در دسترس است، چون داده‌ها باید از یک سوکت محلی
            سرو شوند.
          </p>
        ) : (
          <>
            <div className="flex items-center gap-2 text-[11px]">
              <span
                className={cn(
                  'size-2 rounded-full',
                  mcp.running ? 'bg-emerald-500' : 'bg-muted-foreground/40'
                )}
              />
              <span className="font-semibold text-foreground">
                {mcp.running ? 'در حال اجرا' : mcp.enabled ? 'اجرا نشد' : 'خاموش'}
              </span>
              {mcp.url && (
                <span dir="ltr" className="font-mono text-[10px] text-muted-foreground">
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
                <button
                  type="button"
                  onClick={() => copy('token')}
                  className="shrink-0 rounded-xl border border-border/70 px-2 text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
                  aria-label="کپی توکن"
                >
                  {copied === 'token' ? <RiCheckLine className="size-4" /> : <RiClipboardLine className="size-4" />}
                </button>
                <button
                  type="button"
                  onClick={rotateToken}
                  className="shrink-0 rounded-xl border border-border/70 px-2 text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
                  aria-label="ساخت توکن تازه"
                >
                  <RiRefreshLine className="size-4" />
                </button>
              </div>
              <span className="block text-[10px] text-muted-foreground">
                فقط با این توکن پاسخ می‌دهد؛ بدون آن هیچ کلاینتی به داده‌ها دسترسی ندارد.
              </span>
            </label>

            {snippet && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className={labelClass}>تنظیم آماده برای کلاینت</span>
                  <button
                    type="button"
                    onClick={() => copy('snippet')}
                    className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-primary hover:underline"
                  >
                    {copied === 'snippet' ? <RiCheckLine className="size-3" /> : <RiClipboardLine className="size-3" />}
                    کپی
                  </button>
                </div>
                <pre
                  dir="ltr"
                  className="max-h-44 overflow-auto rounded-xl border border-border/60 bg-secondary/40 p-2.5 text-left font-mono text-[10px] leading-relaxed text-foreground"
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
