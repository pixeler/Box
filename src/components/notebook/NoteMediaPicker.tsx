import React, { useRef, useState } from 'react';
import {
  NOTE_BACKGROUND_PRESETS,
  NOTE_COLOR_PRESETS,
  NOTE_IMAGE_PRESETS,
} from './noteTheme';
import { RiCloseLine, RiUpload2Line } from '@remixicon/react';
import { toast } from '@/lib/toast';
import { cn } from '@/lib/utils';

interface NoteMediaPickerProps {
  /** Whether this picker is editing the note's cover banner or full-page background. */
  target: 'cover' | 'background';
  value?: string | null;
  onSelect: (value: string) => void;
  onRemove: () => void;
  onClose?: () => void;
}

type MediaTab = 'images' | 'textures' | 'upload';

/**
 * Compact dark-styled media picker inspired by Woday's cover/background popover:
 * 3-column curated image gallery (nature, pixel art, kraft paper, abstract),
 * gradients & paper patterns, and local image upload.
 */
export const NoteMediaPicker: React.FC<NoteMediaPickerProps> = ({
  target,
  value,
  onSelect,
  onRemove,
  onClose,
}) => {
  const [tab, setTab] = useState<MediaTab>('images');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const gradients = NOTE_BACKGROUND_PRESETS.filter((p) => p.kind === 'gradient');
  const patterns = NOTE_BACKGROUND_PRESETS.filter((p) => p.kind === 'pattern');

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      toast.error('لطفاً یک فایل تصویری انتخاب کنید');
      return;
    }
    if (file.size > 6 * 1024 * 1024) {
      toast.error('حجم تصویر باید کمتر از ۶ مگابایت باشد');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!dataUrl) return;
      onSelect(dataUrl);
      onClose?.();
    };
    reader.readAsDataURL(file);
  };

  const removeLabel = target === 'cover' ? 'حذف کاور' : 'حذف پس‌زمینه';

  return (
    <div
      dir="rtl"
      role="dialog"
      aria-modal="true"
      aria-label={target === 'cover' ? 'انتخاب کاور' : 'انتخاب پس‌زمینه'}
      className="w-[312px] select-none text-right font-sans"
    >
      <div className="mb-2.5 flex items-center justify-between gap-1">
        <div className="flex items-center gap-1">
          {(
            [
              ['images', 'تصاویر'],
              ['textures', 'بافت و رنگ'],
              ['upload', 'آپلود'],
            ] as [MediaTab, string][]
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={cn(
                'rounded-full px-2.5 py-1 text-[11.5px] font-medium transition-colors',
                tab === id
                  ? 'bg-foreground text-background'
                  : 'text-muted-foreground hover:bg-secondary hover:text-foreground'
              )}
            >
              {label}
            </button>
          ))}
        </div>

        {value && (
          <button
            type="button"
            onClick={() => {
              onRemove();
              onClose?.();
            }}
            className="inline-flex items-center gap-1 rounded-full px-2 py-1 text-[11px] text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive"
            title={removeLabel}
          >
            <RiCloseLine className="size-3.5" />
            <span>حذف</span>
          </button>
        )}
      </div>

      {tab === 'images' && (
        <div className="grid grid-cols-3 gap-1.5">
          {NOTE_IMAGE_PRESETS.map((preset) => {
            const active = value === preset.id || value === preset.url;
            return (
              <button
                key={preset.id}
                type="button"
                title={preset.name}
                aria-label={preset.name}
                aria-pressed={active}
                onClick={() => {
                  onSelect(preset.id);
                  onClose?.();
                }}
                className={cn(
                  'group relative aspect-[16/10] w-full overflow-hidden rounded-lg border bg-secondary transition-transform hover:scale-[1.03] active:scale-[0.98]',
                  active
                    ? 'border-foreground ring-2 ring-foreground/40'
                    : 'border-border/50 hover:border-foreground/30'
                )}
              >
                <img
                  src={preset.url}
                  alt={preset.name}
                  loading="lazy"
                  draggable={false}
                  className="h-full w-full object-cover"
                />
                <span className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/65 to-transparent px-1.5 py-0.5 text-[9.5px] font-medium text-white opacity-0 transition-opacity group-hover:opacity-100">
                  {preset.name}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {tab === 'textures' && (
        <div className="max-h-[260px] space-y-2.5 overflow-y-auto pe-0.5">
          <div>
            <p className="mb-1.5 px-0.5 text-[10.5px] font-medium text-subtle">گرادیانت</p>
            <div className="grid grid-cols-4 gap-1.5">
              {gradients.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  title={preset.name}
                  aria-label={preset.name}
                  onClick={() => {
                    onSelect(preset.id);
                    onClose?.();
                  }}
                  style={preset.style}
                  className={cn(
                    'h-9 rounded-md border transition-transform hover:scale-[1.04]',
                    value === preset.id
                      ? 'border-foreground ring-2 ring-foreground/30'
                      : 'border-border/50'
                  )}
                />
              ))}
            </div>
          </div>

          <div className="border-t border-border/60 pt-2">
            <p className="mb-1.5 px-0.5 text-[10.5px] font-medium text-subtle">پترن کاغذ</p>
            <div className="grid grid-cols-4 gap-1.5">
              {patterns.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  title={preset.name}
                  aria-label={preset.name}
                  onClick={() => {
                    onSelect(preset.id);
                    onClose?.();
                  }}
                  style={preset.style}
                  className={cn(
                    'h-9 rounded-md border transition-transform hover:scale-[1.04]',
                    value === preset.id
                      ? 'border-foreground ring-2 ring-foreground/30'
                      : 'border-border/50'
                  )}
                />
              ))}
            </div>
          </div>

          <div className="border-t border-border/60 pt-2">
            <p className="mb-1.5 px-0.5 text-[10.5px] font-medium text-subtle">رنگ آرام</p>
            <div className="grid grid-cols-4 gap-1.5">
              {NOTE_COLOR_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  title={preset.name}
                  aria-label={preset.name}
                  onClick={() => {
                    onSelect(preset.id);
                    onClose?.();
                  }}
                  className={cn(
                    'h-9 rounded-md border transition-transform hover:scale-[1.04]',
                    preset.lightBg,
                    preset.darkBg,
                    value === preset.id
                      ? 'border-foreground ring-2 ring-foreground/30'
                      : 'border-border/50'
                  )}
                />
              ))}
            </div>
          </div>
        </div>
      )}

      {tab === 'upload' && (
        <div className="py-2">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="flex w-full flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border/80 bg-secondary/35 px-4 py-7 text-center transition-colors hover:border-foreground/40 hover:bg-secondary/60"
          >
            <span className="flex size-10 items-center justify-center rounded-full bg-background text-foreground shadow-xs">
              <RiUpload2Line className="size-5" />
            </span>
            <span className="text-[12.5px] font-medium text-foreground">
              انتخاب تصویر از دستگاه
            </span>
            <span className="text-[11px] text-muted-foreground">
              فرمت‌های JPG، PNG یا WebP تا ۶ مگابایت
            </span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={handleFileChange}
          />
        </div>
      )}
    </div>
  );
};
