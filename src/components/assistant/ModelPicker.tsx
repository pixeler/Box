import React, { useEffect, useState } from 'react';
import * as Popover from '@radix-ui/react-popover';
import {
  RiArrowDownSLine,
  RiCheckLine,
  RiErrorWarningLine,
  RiRefreshLine,
} from '@remixicon/react';
import { saveAiConfig, type AiConfig } from '@/lib/ai/config';
import { listModels } from '@/lib/ai/client';
import { cn } from '@/lib/utils';

interface ModelPickerProps {
  config: AiConfig;
  onChange: (next: AiConfig) => void;
  side?: 'top' | 'bottom';
}

/**
 * The models the user's key can reach, asked from the service each time the
 * picker opens. Lives inline inside the composer toolbar, Antigravity-style.
 */
export const ModelPicker: React.FC<ModelPickerProps> = ({
  config,
  onChange,
  side = 'top',
}) => {
  const [open, setOpen] = useState(false);
  const [models, setModels] = useState<string[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    setLoading(true);
    setError(null);

    listModels(config, controller.signal)
      .then((items) => {
        setModels(items);
      })
      .catch((caught) => {
        if ((caught as Error)?.name === 'AbortError') return;
        setModels(null);
        setError(caught instanceof Error ? caught.message : 'فهرست مدل‌ها خوانده نشد.');
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [open, attempt, config.apiKey, config.baseUrl]);

  const choose = (model: string) => {
    const next: AiConfig = { ...config, model };
    saveAiConfig(next);
    onChange(next);
    setOpen(false);
  };

  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger asChild>
        <button
          type="button"
          className={cn(
            'flex h-7 min-w-0 max-w-[185px] items-center gap-1 rounded-[7px] px-2 text-[11px] font-medium text-muted-foreground transition-colors hover:bg-foreground/[0.06] hover:text-foreground',
            open && 'bg-foreground/[0.08] text-foreground'
          )}
        >
          <span className="truncate" dir="ltr">
            {config.model || 'انتخاب مدل'}
          </span>
          <RiArrowDownSLine
            className={cn(
              'size-3.5 shrink-0 text-subtle transition-transform duration-150',
              open && 'rotate-180'
            )}
          />
        </button>
      </Popover.Trigger>

      <Popover.Portal>
        <Popover.Content
          dir="rtl"
          side={side}
          align="start"
          sideOffset={8}
          className="z-[var(--z-popover)] w-[280px] rounded-[10px] border border-border bg-popover p-1 text-popover-foreground shadow-2xl outline-none"
        >
          <div className="flex items-center justify-between px-2 pb-1 pt-1.5">
            <span className="text-[10.5px] font-medium text-subtle">مدل‌های در دسترس</span>
            {!loading && (
              <button
                type="button"
                onClick={() => setAttempt((value) => value + 1)}
                aria-label="تازه‌سازی فهرست مدل‌ها"
                className="flex size-5 items-center justify-center rounded-[5px] text-subtle transition-colors hover:bg-secondary hover:text-foreground"
              >
                <RiRefreshLine className="size-3" />
              </button>
            )}
          </div>

          {loading && (
            <p className="flex items-center gap-2 px-2 py-2.5 text-[11px] text-muted-foreground">
              <span className="size-1.5 animate-pulse rounded-full bg-foreground/60" />
              در حال خواندن از سرویس…
            </p>
          )}

          {error && !loading && (
            <div className="space-y-2 px-2 py-2">
              <p className="flex items-start gap-1.5 text-[11px] leading-relaxed text-destructive">
                <RiErrorWarningLine className="mt-0.5 size-3.5 shrink-0" />
                {error}
              </p>
              <button
                type="button"
                onClick={() => setAttempt((value) => value + 1)}
                className="inline-flex items-center gap-1 rounded-[6px] border border-border px-2 py-1 text-[10.5px] text-foreground transition-colors hover:bg-secondary"
              >
                <RiRefreshLine className="size-3" />
                تلاش دوباره
              </button>
            </div>
          )}

          {!loading && !error && models && models.length === 0 && (
            <p className="px-2 py-2 text-[11px] leading-relaxed text-muted-foreground">
              سرویس فهرستی برنگرداند. نام مدل را در تنظیمات دستیار وارد کن.
            </p>
          )}

          {!loading && !error && models && models.length > 0 && (
            <ul className="max-h-[260px] space-y-0.5 overflow-y-auto py-0.5">
              {models.map((id) => {
                const active = id === config.model;
                return (
                  <li key={id}>
                    <button
                      type="button"
                      onClick={() => choose(id)}
                      className={cn(
                        'flex w-full items-center gap-2 rounded-[6px] px-2 py-1.5 text-right transition-colors hover:bg-secondary',
                        active ? 'bg-secondary/80 text-foreground' : 'text-muted-foreground hover:text-foreground'
                      )}
                    >
                      <span
                        dir="ltr"
                        className="min-w-0 flex-1 truncate text-left text-[11.5px] font-medium"
                      >
                        {id}
                      </span>
                      {active && <RiCheckLine className="size-3.5 shrink-0 text-foreground" />}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
};
