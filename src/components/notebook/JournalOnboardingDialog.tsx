import React, { useEffect, useState } from 'react';
import {
  RiArchiveDrawerLine,
  RiCalendarCheckLine,
  RiCheckLine,
  RiCheckboxCircleLine,
  RiEditLine,
  RiQuillPenLine,
} from '@remixicon/react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/dialog';
import { Switch } from '@/components/ui/switch';
import { useOverlayLayer } from '@/lib/overlayLayer';
import {
  JOURNAL_STYLE_PRESETS,
  type JournalStyleId,
} from '@/lib/noteTemplates';
import { formatJournalTitle, getJournalPreferences } from '@/lib/journal';
import { getTodayJalaliKey, parseJalaliKey, PERSIAN_MONTH_NAMES, toPersianDigits } from '@/lib/jalali';
import { cn } from '@/lib/utils';

interface JournalOnboardingDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  mode: 'onboarding' | 'settings';
  dateKey: string;
  onComplete: (opts: { style: JournalStyleId; includeTasks: boolean }) => Promise<void> | void;
  onOpenTemplateEditor?: () => void;
}

export const JournalOnboardingDialog: React.FC<JournalOnboardingDialogProps> = ({
  open,
  onOpenChange,
  mode,
  dateKey,
  onComplete,
  onOpenTemplateEditor,
}) => {
  const { zIndex } = useOverlayLayer(open);
  const [style, setStyle] = useState<JournalStyleId>('minimal');
  const [includeTasks, setIncludeTasks] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    const saved = getJournalPreferences();
    setStyle(saved.style);
    setIncludeTasks(saved.includeTasks);
    setSubmitting(false);
  }, [open]);

  const handleSelectStyle = (nextStyle: JournalStyleId) => {
    setStyle(nextStyle);
    const preset = JOURNAL_STYLE_PRESETS.find((item) => item.id === nextStyle);
    if (preset) {
      setIncludeTasks(preset.defaultIncludeTasks);
    }
  };

  const handleSubmit = async () => {
    if (submitting) return;
    setSubmitting(true);
    try {
      await onComplete({ style, includeTasks });
    } finally {
      setSubmitting(false);
    }
  };

  const parsedDate = parseJalaliKey(dateKey);
  const yearLabel = toPersianDigits(parsedDate.jy);
  const monthLabel = PERSIAN_MONTH_NAMES[parsedDate.jm - 1] || '';
  const sampleTitle = formatJournalTitle(dateKey);
  const isToday = dateKey === getTodayJalaliKey();

  const previewSections =
    style === 'minimal'
      ? ['امروز چطور گذشت؟']
      : style === 'reflection'
      ? ['امروز', 'یک نکتهٔ مهم یا قدردانی']
      : ['امروز'];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        dir="rtl"
        overlayProps={{ style: { zIndex: zIndex - 1 } }}
        style={{ zIndex }}
        className="max-w-[460px] gap-0 overflow-hidden p-0"
      >
        {/* Header */}
        <div className="px-5 pb-4 pt-5">
          <div className="flex items-start gap-3 pl-8">
            <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-secondary/80 text-foreground">
              <RiQuillPenLine className="size-[18px]" />
            </div>
            <div className="min-w-0">
              <DialogTitle className="text-[15px] font-semibold leading-6 text-foreground">
                {mode === 'onboarding' ? 'شروع روزنوشت' : 'سبک روزنوشت'}
              </DialogTitle>
              <DialogDescription className="mt-0.5 text-[12px] leading-5 text-muted-foreground">
                {mode === 'onboarding'
                  ? 'یک صفحهٔ آرام برای هر روز؛ هر زمان برگردی ادامهٔ همان روز باز می‌شود.'
                  : 'قالب پیش‌فرض روزنوشت‌های بعدی را انتخاب کن.'}
              </DialogDescription>
            </div>
          </div>

          {mode === 'onboarding' && (
            <div className="mt-4 grid grid-cols-2 gap-2">
              <div className="flex items-center gap-2 rounded-xl border border-border/60 bg-secondary/35 px-3 py-2">
                <RiCalendarCheckLine className="size-4 shrink-0 text-muted-foreground" />
                <div className="min-w-0">
                  <p className="truncate text-[11.5px] font-medium text-foreground">
                    یک صفحه برای هر روز
                  </p>
                  <p className="truncate text-[10.5px] text-muted-foreground">
                    بدون ساخت یادداشت تکراری
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 rounded-xl border border-border/60 bg-secondary/35 px-3 py-2">
                <RiArchiveDrawerLine className="size-4 shrink-0 text-muted-foreground" />
                <div className="min-w-0">
                  <p className="truncate text-[11.5px] font-medium text-foreground">
                    بایگانی خودکار
                  </p>
                  <p className="truncate text-[10.5px] text-muted-foreground">
                    روزنوشت / {yearLabel} / {monthLabel}
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Body */}
        <div className="space-y-4 border-t border-border/60 px-5 py-4">
          {/* Style presets */}
          <div>
            <p className="mb-2 text-[11.5px] font-medium text-muted-foreground">
              چه ساختاری برای شروع راحت‌تر است؟
            </p>
            <div className="space-y-1.5" role="radiogroup" aria-label="سبک روزنوشت">
              {JOURNAL_STYLE_PRESETS.map((preset) => {
                const selected = style === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    aria-pressed={selected}
                    onClick={() => handleSelectStyle(preset.id)}
                    className={cn(
                      'flex w-full items-start gap-2.5 rounded-xl border px-3 py-2.5 text-right outline-none transition-colors',
                      selected
                        ? 'border-foreground/25 bg-secondary/85 text-foreground'
                        : 'border-border/60 bg-transparent text-foreground hover:bg-secondary/45'
                    )}
                  >
                    <span
                      className={cn(
                        'mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full border transition-colors',
                        selected
                          ? 'border-foreground bg-foreground text-background'
                          : 'border-border bg-transparent text-transparent'
                      )}
                    >
                      <RiCheckLine className="size-3" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[12.5px] font-medium leading-5 text-foreground">
                          {preset.title}
                        </span>
                        {preset.badge && (
                          <span className="rounded-full bg-secondary px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
                            {preset.badge}
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-[11.5px] leading-5 text-muted-foreground">
                        {preset.description}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Toggle for live today tasks */}
          <div className="flex w-full items-center justify-between gap-3 rounded-xl border border-border/60 bg-secondary/25 px-3 py-2.5 text-right transition-colors hover:bg-secondary/45">
            <div className="min-w-0">
              <p className="text-[12px] font-medium text-foreground">
                افزودن کارهای امروز به پایین صفحه
              </p>
              <p className="text-[11px] text-muted-foreground">
                فهرست زندهٔ کارهای همان روز در انتهای روزنوشت نمایش داده می‌شود
              </p>
            </div>
            <Switch
              checked={includeTasks}
              onChange={(next) => setIncludeTasks(next)}
              label="افزودن کارهای امروز"
              size="sm"
            />
          </div>

          {/* Compact live preview */}
          <div className="rounded-xl border border-border/60 bg-background/60 px-3.5 py-3">
            <div className="flex items-center justify-between gap-2 text-[10.5px] text-subtle">
              <span>پیش‌نمایش صفحه</span>
              <span className="truncate">
                روزنوشت / {yearLabel} / {monthLabel}
              </span>
            </div>
            <p className="mt-1.5 text-[13px] font-semibold text-foreground">{sampleTitle}</p>
            <div className="mt-2 space-y-2">
              {previewSections.map((heading) => (
                <div key={heading} className="space-y-1">
                  <p className="text-[11.5px] font-medium text-foreground/85">{heading}</p>
                  <div className="h-1.5 w-3/4 rounded-full bg-secondary/70" />
                </div>
              ))}
              {includeTasks && (
                <div className="flex items-center gap-1.5 pt-0.5 text-[11px] text-muted-foreground">
                  <RiCheckboxCircleLine className="size-3.5 shrink-0 text-muted-foreground" />
                  <span>کارهای امروز (لیست زنده)</span>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-2 border-t border-border/60 bg-secondary/20 px-5 py-3">
          <div>
            {mode === 'settings' && onOpenTemplateEditor ? (
              <button
                type="button"
                onClick={() => {
                  onOpenChange(false);
                  onOpenTemplateEditor();
                }}
                className="flex h-8 items-center gap-1.5 rounded-full px-2.5 text-[11.5px] font-medium text-muted-foreground outline-none transition-colors hover:bg-secondary/70 hover:text-foreground"
              >
                <RiEditLine className="size-3.5" />
                <span>ویرایش دستی تمپلیت</span>
              </button>
            ) : (
              <span className="text-[11px] text-subtle">
                هر زمان با کلیک راست قابل تغییر است
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => onOpenChange(false)}
              disabled={submitting}
              className="flex h-8 items-center rounded-full px-3 text-[12px] font-medium text-muted-foreground outline-none transition-colors hover:bg-secondary/70 hover:text-foreground disabled:opacity-50"
            >
              انصراف
            </button>
            <button
              type="button"
              onClick={handleSubmit}
              disabled={submitting}
              className="flex h-8 items-center gap-1.5 rounded-full bg-foreground px-3.5 text-[12px] font-medium text-background outline-none transition-opacity hover:opacity-90 disabled:cursor-wait disabled:opacity-60"
            >
              <span>
                {submitting
                  ? 'در حال آماده‌سازی…'
                  : mode === 'onboarding'
                  ? isToday
                    ? 'ساخت روزنوشت امروز'
                    : 'ساخت روزنوشت این روز'
                  : 'ذخیره سبک'}
              </span>
            </button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};
