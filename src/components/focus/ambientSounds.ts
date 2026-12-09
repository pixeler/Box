export type AmbientSoundId =
  | 'rain'
  | 'sea'
  | 'forest'
  | 'cafe'
  | 'white'
  | 'brown';

export type AmbientIntensity = 'low' | 'medium' | 'high';

export interface AmbientOptions {
  intensity: AmbientIntensity;
  thunder: boolean;
  umbrella: boolean;
  seagulls: boolean;
  birds: boolean;
}

export interface AmbientOptionSupport {
  intensity: true;
  thunder?: boolean;
  umbrella?: boolean;
  seagulls?: boolean;
  birds?: boolean;
}

export interface AmbientSoundMeta {
  id: AmbientSoundId;
  label: string;
  sublabel: string;
  audioSrc: string;
  /** Used for the lighter end of the rain intensity mix. */
  altAudioSrc?: string;
  gradient: string;
  accent: string;
  options: AmbientOptionSupport;
}

export const AMBIENT_INTENSITIES: Array<{ id: AmbientIntensity; label: string }> = [
  { id: 'low', label: 'آرام' },
  { id: 'medium', label: 'معمولی' },
  { id: 'high', label: 'شدید' },
];

export const DEFAULT_AMBIENT_OPTIONS: AmbientOptions = {
  intensity: 'medium',
  thunder: false,
  umbrella: false,
  seagulls: true,
  birds: true,
};

export const AMBIENT_SOUNDS: AmbientSoundMeta[] = [
  {
    id: 'rain',
    label: 'باران',
    sublabel: 'بارش، رعد و چتر',
    audioSrc: '/sounds/rain/heavy-rain.mp3',
    altAudioSrc: '/sounds/rain/light-rain.mp3',
    gradient: 'from-sky-950 via-sky-800 to-cyan-600',
    accent: 'text-sky-300',
    options: { intensity: true, thunder: true, umbrella: true },
  },
  {
    id: 'sea',
    label: 'دریا',
    sublabel: 'امواج و مرغ دریایی',
    audioSrc: '/sounds/sea/waves.mp3',
    gradient: 'from-blue-950 via-blue-800 to-teal-600',
    accent: 'text-teal-300',
    options: { intensity: true, seagulls: true },
  },
  {
    id: 'forest',
    label: 'جنگل',
    sublabel: 'پرندگان و نسیم',
    audioSrc: '/sounds/forest/jungle.mp3',
    gradient: 'from-emerald-950 via-emerald-800 to-lime-600',
    accent: 'text-emerald-300',
    options: { intensity: true, birds: true },
  },
  {
    id: 'cafe',
    label: 'کافه',
    sublabel: 'همهمهٔ آرام',
    audioSrc: '/sounds/cafe/cafe.mp3',
    gradient: 'from-stone-950 via-amber-900 to-orange-700',
    accent: 'text-amber-300',
    options: { intensity: true },
  },
  {
    id: 'white',
    label: 'نویز سفید',
    sublabel: 'پوشش صداهای محیط',
    audioSrc: '/sounds/noise/white-noise.mp3',
    gradient: 'from-slate-950 via-slate-700 to-slate-400',
    accent: 'text-slate-200',
    options: { intensity: true },
  },
  {
    id: 'brown',
    label: 'نویز قهوه‌ای',
    sublabel: 'عمیق و کم‌فرکانس',
    audioSrc: '/sounds/noise/brown-noise.mp3',
    gradient: 'from-stone-950 via-amber-950 to-stone-600',
    accent: 'text-amber-200',
    options: { intensity: true },
  },
];

const AMBIENT_IDS = new Set<string>(AMBIENT_SOUNDS.map((sound) => sound.id));
const INTENSITIES = new Set<string>(AMBIENT_INTENSITIES.map((level) => level.id));

export const isAmbientSoundId = (value: unknown): value is AmbientSoundId =>
  typeof value === 'string' && AMBIENT_IDS.has(value);

export const getAmbientSound = (id: AmbientSoundId): AmbientSoundMeta | undefined =>
  AMBIENT_SOUNDS.find((sound) => sound.id === id);

export const sanitizeAmbientOptions = (value: unknown): AmbientOptions => {
  const candidate = value && typeof value === 'object' ? (value as Record<string, unknown>) : {};
  return {
    intensity: INTENSITIES.has(String(candidate.intensity))
      ? (candidate.intensity as AmbientIntensity)
      : DEFAULT_AMBIENT_OPTIONS.intensity,
    thunder: candidate.thunder === true,
    umbrella: candidate.umbrella === true,
    seagulls: candidate.seagulls !== false,
    birds: candidate.birds !== false,
  };
};

export const describeAmbientSelection = (
  id: AmbientSoundId | null,
  options: AmbientOptions
): string => {
  if (!id) return 'بدون صدا';
  const sound = getAmbientSound(id);
  if (!sound) return 'بدون صدا';

  const parts = [sound.label];
  const intensity = AMBIENT_INTENSITIES.find((level) => level.id === options.intensity);
  if (intensity) parts.push(intensity.label);
  if (id === 'rain' && options.thunder) parts.push('رعد');
  if (id === 'rain' && options.umbrella) parts.push('چتر');
  if (id === 'sea' && options.seagulls) parts.push('مرغ دریایی');
  if (id === 'forest' && options.birds) parts.push('پرندگان');
  return parts.join(' · ');
};
