import React from 'react';
import {
  RiCheckLine,
  RiCupLine,
  RiHeadphoneLine,
  RiLeafLine,
  RiMusic2Line,
  RiRainyLine,
  RiSparklingLine,
  RiVolumeMuteLine,
  RiVolumeUpLine,
  RiWaterFlashLine,
} from '@remixicon/react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Switch } from '@/components/ui/switch';
import { toPersianDigits } from '@/lib/jalali';
import { cn } from '@/lib/utils';
import {
  AMBIENT_INTENSITIES,
  AMBIENT_SOUNDS,
  describeAmbientSelection,
  type AmbientIntensity,
  type AmbientOptions,
  type AmbientSoundId,
  type AmbientSoundMeta,
} from './ambientSounds';
import { useFocusTimer } from './FocusTimerContext';

const SOUND_ICONS: Record<AmbientSoundId, React.ComponentType<{ className?: string }>> = {
  rain: RiRainyLine,
  sea: RiWaterFlashLine,
  forest: RiLeafLine,
  cafe: RiCupLine,
  white: RiSparklingLine,
  brown: RiMusic2Line,
};

const SoundCard: React.FC<{
  sound: AmbientSoundMeta;
  selected: boolean;
  onSelect: () => void;
}> = ({ sound, selected, onSelect }) => {
  const Icon = SOUND_ICONS[sound.id];
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onSelect}
      className={cn(
        'group relative min-h-[112px] overflow-hidden rounded-2xl border text-right outline-none transition duration-200 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-popover',
        selected
          ? 'border-white/35 ring-2 ring-foreground/15'
          : 'border-white/10 hover:-translate-y-0.5 hover:border-white/25'
      )}
    >
      <div className={cn('absolute inset-0 bg-gradient-to-br', sound.gradient)} />
      <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/30 to-black/5" />
      <div className="relative flex min-h-[112px] flex-col justify-between p-3 text-white">
        <div className="flex items-start justify-between gap-2">
          <span className="flex size-8 items-center justify-center rounded-xl border border-white/15 bg-black/20 text-white/90 backdrop-blur-sm">
            <Icon className="size-4" />
          </span>
          <span
            className={cn(
              'flex size-5 items-center justify-center rounded-full border transition-colors',
              selected
                ? 'border-white bg-white text-black'
                : 'border-white/40 bg-black/15 text-transparent'
            )}
          >
            <RiCheckLine className="size-3.5" />
          </span>
        </div>
        <div className="min-w-0">
          <p className="truncate text-[12.5px] font-bold">{sound.label}</p>
          <p className="mt-0.5 truncate text-[10px] text-white/65">{sound.sublabel}</p>
        </div>
      </div>
    </button>
  );
};

const ToggleRow: React.FC<{
  label: string;
  hint: string;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
}> = ({ label, hint, checked, onCheckedChange }) => (
  <div className="flex w-full items-center justify-between gap-3 rounded-xl px-2 py-2.5 text-right transition-colors hover:bg-foreground/[0.04]">
    <span className="min-w-0">
      <span className="block text-[11.5px] font-medium text-foreground">{label}</span>
      <span className="mt-0.5 block text-[10px] text-muted-foreground">{hint}</span>
    </span>
    <Switch checked={checked} onChange={onCheckedChange} label={label} size="sm" />
  </div>
);

const OptionPanel: React.FC<{
  sound: AmbientSoundMeta;
  options: AmbientOptions;
  onChange: (patch: Partial<AmbientOptions>) => void;
}> = ({ sound, options, onChange }) => (
  <div className="mt-3 rounded-2xl border border-border/60 bg-foreground/[0.025] p-3">
    <p className="mb-2 px-1 text-[10.5px] font-semibold text-muted-foreground">
      تنظیمات {sound.label}
    </p>

    <div className="mb-1 px-1">
      <p className="mb-1.5 text-[10px] text-muted-foreground">شدت</p>
      <div className="grid grid-cols-3 gap-1 rounded-full bg-foreground/[0.05] p-0.5">
        {AMBIENT_INTENSITIES.map((level) => {
          const active = options.intensity === level.id;
          return (
            <button
              key={level.id}
              type="button"
              onClick={() => onChange({ intensity: level.id as AmbientIntensity })}
              className={cn(
                'h-7 rounded-full text-[10.5px] transition-colors',
                active
                  ? 'bg-background font-semibold text-foreground shadow-sm'
                  : 'text-muted-foreground hover:text-foreground'
              )}
            >
              {level.label}
            </button>
          );
        })}
      </div>
    </div>

    {sound.options.thunder && (
      <ToggleRow
        label="رعد و برق"
        hint="رعدهای پراکنده در پس‌زمینهٔ باران"
        checked={options.thunder}
        onCheckedChange={(checked) => onChange({ thunder: checked })}
      />
    )}
    {sound.options.umbrella && (
      <ToggleRow
        label="باران روی چتر"
        hint="صدای نزدیک‌تر قطره‌ها روی پارچه"
        checked={options.umbrella}
        onCheckedChange={(checked) => onChange({ umbrella: checked })}
      />
    )}
    {sound.options.seagulls && (
      <ToggleRow
        label="مرغ دریایی"
        hint="فاصلهٔ روشن و پرنده‌های ساحل"
        checked={options.seagulls}
        onCheckedChange={(checked) => onChange({ seagulls: checked })}
      />
    )}
    {sound.options.birds && (
      <ToggleRow
        label="پرندگان جنگل"
        hint="لایهٔ سبک پرنده‌ها روی فضای جنگل"
        checked={options.birds}
        onCheckedChange={(checked) => onChange({ birds: checked })}
      />
    )}
  </div>
);

export const AmbientSoundPicker: React.FC<{
  open: boolean;
  onOpenChange: (open: boolean) => void;
}> = ({ open, onOpenChange }) => {
  const {
    activeSoundId,
    soundOptions,
    timerState,
    isSoundPlaying,
    soundEnabled,
    soundVolume,
    selectSound,
    clearSound,
    setSoundOption,
    setSoundVolume,
  } = useFocusTimer();

  const selected = AMBIENT_SOUNDS.find((sound) => sound.id === activeSoundId) || null;
  const running = timerState === 'running';

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        dir="rtl"
        className="max-h-[90dvh] w-[min(780px,calc(100vw-24px))] max-w-none overflow-hidden p-0"
      >
        <div className="flex max-h-[90dvh] flex-col">
          <div className="border-b border-border/60 px-5 pb-4 pe-14 pt-5">
            <DialogHeader className="text-right">
              <DialogTitle className="flex items-center gap-2 text-[17px]">
                <span className="flex size-8 items-center justify-center rounded-xl bg-foreground/[0.06] text-foreground">
                  <RiHeadphoneLine className="size-4" />
                </span>
                صدای تمرکز
              </DialogTitle>
              <DialogDescription className="mt-1 text-[11.5px] leading-6">
                یک صدا انتخاب کن و همان لحظه تنظیماتش را متناسب با فضایی که می‌خواهی بساز.
              </DialogDescription>
            </DialogHeader>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-6 pt-4 sm:px-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-[10.5px] text-muted-foreground">
                {selected ? describeAmbientSelection(selected.id, soundOptions) : 'صدایی انتخاب نشده'}
              </p>
              {selected && (
                <button
                  type="button"
                  onClick={clearSound}
                  className="text-[10.5px] text-muted-foreground transition-colors hover:text-foreground"
                >
                  بدون صدا
                </button>
              )}
            </div>

            <div className="mt-2 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
              {AMBIENT_SOUNDS.map((sound) => (
                <SoundCard
                  key={sound.id}
                  sound={sound}
                  selected={activeSoundId === sound.id}
                  onSelect={() => selectSound(sound.id)}
                />
              ))}
            </div>

            {selected && (
              <OptionPanel
                sound={selected}
                options={soundOptions}
                onChange={setSoundOption}
              />
            )}

            {!selected && (
              <div className="mt-4 rounded-2xl border border-dashed border-border/70 p-4 text-center">
                <p className="text-[11.5px] text-muted-foreground">
                  یک صدا را انتخاب کن تا گزینه‌های شدت و جزئیاتش باز شود.
                </p>
              </div>
            )}
          </div>

          <div className="border-t border-border/60 bg-card/60 px-4 py-3.5 sm:px-5">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setSoundVolume(soundVolume > 0 ? 0 : 0.5)}
                title={soundVolume > 0 ? 'بی‌صدا کردن' : 'بلند کردن صدا'}
                className="flex size-8 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-foreground/[0.06] hover:text-foreground"
              >
                {soundVolume > 0 ? (
                  <RiVolumeUpLine className="size-4" />
                ) : (
                  <RiVolumeMuteLine className="size-4" />
                )}
              </button>
              <input
                type="range"
                min="0"
                max="1"
                step="0.05"
                value={soundVolume}
                onChange={(event) => setSoundVolume(parseFloat(event.target.value))}
                className="h-1.5 w-full cursor-pointer appearance-none rounded-full bg-foreground/10 accent-foreground"
                aria-label="بلندی صدای تمرکز"
              />
              <span className="w-9 shrink-0 text-center text-[10.5px] tabular-nums text-muted-foreground">
                {toPersianDigits(Math.round(soundVolume * 100))}٪
              </span>
            </div>

            <p className="mt-2 text-[10px] leading-5 text-muted-foreground/75">
              {running
                ? isSoundPlaying
                  ? 'صدا همراه با تمرکز در حال پخش است.'
                  : soundEnabled
                  ? 'برای شروع صدا، یک کارت را انتخاب کن.'
                  : 'صدا خاموش است؛ با انتخاب یک کارت دوباره روشن می‌شود.'
                : 'با شروع تمرکز پخش می‌شود و با مکث یا پایان جلسه قطع می‌شود.'}
            </p>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};
