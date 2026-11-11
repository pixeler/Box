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
}

/**
 * The models the user's key can reach, asked from the service each time the
 * picker opens. This list is never hard-coded: if the service does not answer,
 * the picker says so instead of offering a model that may not exist.
 */
export const ModelPicker: React.FC<ModelPickerProps> = ({ config, onChange }) => {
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
          className="flex min-w-0 max-w-[190px] items-center gap-1 rounded-full border border-border/60 bg-secondary/40 px-2 py-1 text-[10px] font-semibold text-foreground transition-colors hover:bg-secondary"
        >
          <span className="truncate" dir="ltr">
            {config.model || 'انتخاب مدل'}
          </span>
          <RiArrowDownSLine className="size-3 shrink-0 text-muted-foreground" />
        </button>
      </Popover.Trigger>

      <Popover.Portal>
        <Popover.Content
          dir="rtl"
          side="bottom"
          align="start"
          sideOffset={8}
          className="z-[420] w-[290px] rounded-2xl border border-border/70 bg-card/98 p-1.5 shadow-2xl backdrop-blur-xl"
        >
          <p className="px-2 pb-1 pt-1 text-[10px] font-semibold text-muted-foreground">
            مدل‌های در دسترس این کلید
          </p>

          {loading && (
            <p className="flex items-center gap-1.5 px-2 py-2 text-[10.5px] text-muted-foreground">
              <span className="size-1.5 animate-pulse rounded-full bg-primary" />
              در حال خواندن از سرویس…
            </p>
          )}

          {error && !loading && (
            <div className="space-y-1.5 px-2 py-2">
              <p className="flex items-start gap-1.5 text-[10.5px] leading-relaxed text-destructive">
                <RiErrorWarningLine className="mt-0.5 size-3.5 shrink-0" />
                {error}
              </p>
              <button
                type="button"
                onClick={() => setAttempt((value) => value + 1)}
                className="flex items-center gap-1 rounded-lg border border-border/70 px-2 py-1 text-[10px] text-foreground transition-colors hover:bg-secondary"
              >
                <RiRefreshLine className="size-3" />
                دوباره تلاش کن
              </button>
            </div>
          )}

          {!loading && !error && models && models.length === 0 && (
            <p className="px-2 py-2 text-[10.5px] leading-relaxed text-muted-foreground">
              سرویس فهرستی برنگرداند. نام مدل را در تنظیمات دستیار بنویس.
            </p>
          )}

          {!loading && !error && models && models.length > 0 && (
            <ul className="max-h-[286px] space-y-0.5 overflow-y-auto">
              {models.map((id) => {
                const active = id === config.model;
                return (
                  <li key={id}>
                    <button
                      type="button"
                      onClick={() => choose(id)}
                      className={cn(
                        'flex w-full items-center gap-2 rounded-xl px-2 py-1.5 text-right transition-colors hover:bg-secondary',
                        active && 'bg-secondary/70'
                      )}
                    >
                      <span
                        dir="ltr"
                        className="min-w-0 flex-1 truncate text-left text-[11px] font-medium text-foreground"
                      >
                        {id}
                      </span>
                      {active && <RiCheckLine className="size-3.5 shrink-0 text-primary" />}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}

          <p className="border-t border-border/50 px-2 pt-1.5 text-[9px] leading-relaxed text-muted-foreground">
            فهرست مستقیم از سرویس خوانده می‌شود. مدلی که اینجا نیست را با نام دقیقش در تنظیمات
            وارد کن.
          </p>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
};
