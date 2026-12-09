import {
  DEFAULT_AMBIENT_OPTIONS,
  getAmbientSound,
  type AmbientIntensity,
  type AmbientOptions,
  type AmbientSoundId,
} from '@/components/focus/ambientSounds';

const clamp01 = (value: number): number => Math.min(1, Math.max(0, value));

const INTENSITY_GAIN: Record<AmbientIntensity, number> = {
  low: 0.42,
  medium: 0.68,
  high: 0.9,
};

/** Rain crossfades between the light and heavy recordings. */
const RAIN_MIX: Record<AmbientIntensity, { heavy: number; light: number }> = {
  low: { heavy: 0.14, light: 0.76 },
  medium: { heavy: 0.48, light: 0.34 },
  high: { heavy: 0.9, light: 0 },
};

const OVERLAY_VOLUME = {
  umbrella: 0.48,
  seagulls: 0.32,
  birds: 0.36,
} as const;

type OverlayId = keyof typeof OVERLAY_VOLUME;

const OVERLAY_SOURCES: Record<OverlayId, string> = {
  umbrella: '/sounds/rain/umbrella.mp3',
  seagulls: '/sounds/sea/seagulls.mp3',
  birds: '/sounds/forest/birds.mp3',
};

const THUNDER_SRC = '/sounds/rain/thunder.mp3';

/**
 * A single ambient scene: one base recording, an optional light/heavy rain
 * crossfade, and accents such as thunder, an umbrella, seagulls or birds.
 * Playback is deliberately independent of the mixer UI so the focus timer can
 * pause and resume the same scene without losing its place.
 */
export class AmbientAudioEngine {
  private readonly base = new Audio();
  private readonly alt = new Audio();
  private readonly overlayElements = new Map<OverlayId, HTMLAudioElement>();
  private readonly thunder = new Audio();
  private selectedId: AmbientSoundId | null = null;
  private options: AmbientOptions = DEFAULT_AMBIENT_OPTIONS;
  private volume = 0.5;
  private playing = false;
  private thunderTimer: number | null = null;
  private thunderStopTimer: number | null = null;

  constructor() {
    this.base.loop = true;
    this.base.preload = 'auto';
    this.alt.loop = true;
    this.alt.preload = 'auto';
    this.thunder.preload = 'auto';
  }

  setVolume(volume: number): void {
    this.volume = clamp01(volume);
    this.applyVolumes();
    this.thunder.volume = this.volume * 0.55;
  }

  async play(id: AmbientSoundId, options: AmbientOptions): Promise<boolean> {
    this.playing = true;
    this.selectedId = id;
    this.options = options;

    const changed = this.configureSources();
    if (changed) {
      this.base.currentTime = 0;
      this.alt.currentTime = 0;
    }
    this.applyVolumes();
    this.syncOverlays();
    this.scheduleThunder();
    return this.playBase();
  }

  /**
   * Applies option changes without restarting the base loop. Changing the
   * selected sound swaps the base recording.
   */
  async sync(id: AmbientSoundId, options: AmbientOptions): Promise<boolean> {
    const previousId = this.selectedId;
    const sourceChanged = this.configureSources(id);
    this.selectedId = id;
    const changed = id !== previousId || sourceChanged;
    this.options = options;
    if (!this.playing) return false;

    if (changed) {
      this.base.pause();
      this.alt.pause();
      this.base.currentTime = 0;
      this.alt.currentTime = 0;
    }
    this.applyVolumes();
    this.syncOverlays();
    this.scheduleThunder();
    return this.playBase();
  }

  pause(): void {
    this.playing = false;
    this.clearThunderTimers();
    this.base.pause();
    this.alt.pause();
    this.thunder.pause();
    for (const element of this.overlayElements.values()) element.pause();
  }

  dispose(): void {
    this.pause();
    for (const element of [this.base, this.alt, this.thunder, ...this.overlayElements.values()]) {
      element.removeAttribute('src');
      element.load();
    }
    this.overlayElements.clear();
  }

  private configureSources(id = this.selectedId): boolean {
    if (!id) return false;
    const meta = getAmbientSound(id);
    if (!meta) return false;

    let changed = false;
    if (this.base.getAttribute('src') !== meta.audioSrc) {
      this.base.src = meta.audioSrc;
      changed = true;
    }

    if (meta.altAudioSrc) {
      if (this.alt.getAttribute('src') !== meta.altAudioSrc) {
        this.alt.src = meta.altAudioSrc;
        changed = true;
      }
    } else if (this.alt.getAttribute('src')) {
      this.alt.pause();
      this.alt.removeAttribute('src');
      this.alt.load();
    }

    return changed;
  }

  private applyVolumes(): void {
    const master = this.volume;
    const meta = this.selectedId ? getAmbientSound(this.selectedId) : null;
    const intensity = this.options.intensity;

    if (this.selectedId === 'rain' && meta?.altAudioSrc) {
      const mix = RAIN_MIX[intensity];
      this.base.volume = clamp01(master * mix.heavy);
      this.alt.volume = clamp01(master * mix.light);
    } else {
      this.base.volume = clamp01(master * INTENSITY_GAIN[intensity]);
      this.alt.volume = 0;
    }

    for (const [id, element] of this.overlayElements) {
      element.volume = clamp01(master * OVERLAY_VOLUME[id]);
    }
    this.thunder.volume = clamp01(master * 0.55);
  }

  private syncOverlays(): void {
    const desired = new Set<OverlayId>();
    if (this.selectedId === 'rain' && this.options.umbrella) desired.add('umbrella');
    if (this.selectedId === 'sea' && this.options.seagulls) desired.add('seagulls');
    if (this.selectedId === 'forest' && this.options.birds) desired.add('birds');

    for (const [id, element] of this.overlayElements) {
      if (!desired.has(id)) element.pause();
    }

    if (!this.playing) return;
    for (const id of desired) {
      let element = this.overlayElements.get(id);
      if (!element) {
        element = new Audio(OVERLAY_SOURCES[id]);
        element.loop = true;
        element.preload = 'auto';
        this.overlayElements.set(id, element);
      }
      element.volume = clamp01(this.volume * OVERLAY_VOLUME[id]);
      if (element.paused) {
        void element.play().catch((error) => {
          console.warn('Ambient accent could not start:', error);
        });
      }
    }
  }

  private async playBase(): Promise<boolean> {
    if (!this.playing || !this.selectedId) return false;

    const attempts: Array<Promise<boolean>> = [
      this.base.play().then(
        () => true,
        (error) => {
          console.warn('Ambient sound could not start:', error);
          return false;
        }
      ),
    ];

    if (this.alt.getAttribute('src')) {
      attempts.push(
        this.alt.play().then(
          () => true,
          () => false
        )
      );
    }

    const results = await Promise.all(attempts);
    return this.playing && results.some(Boolean);
  }

  private scheduleThunder(): void {
    this.clearThunderTimers();

    if (!this.playing || this.selectedId !== 'rain' || !this.options.thunder) {
      this.thunder.pause();
      this.thunder.currentTime = 0;
      return;
    }

    if (this.thunder.getAttribute('src') !== THUNDER_SRC) {
      this.thunder.src = THUNDER_SRC;
    }

    const boom = () => {
      if (!this.playing || this.selectedId !== 'rain' || !this.options.thunder) return;

      try {
        this.thunder.currentTime = 0;
        this.thunder.volume = clamp01(this.volume * 0.55);
        void this.thunder.play().catch((error) => {
          console.warn('Thunder could not start:', error);
        });
      } catch {
        /* The next cycle can still try. */
      }

      this.thunderStopTimer = window.setTimeout(() => {
        this.thunder.pause();
        this.thunder.currentTime = 0;
      }, 12000);
      this.thunderTimer = window.setTimeout(boom, 22000 + Math.random() * 22000);
    };

    this.thunderTimer = window.setTimeout(boom, 4500 + Math.random() * 6500);
  }

  private clearThunderTimers(): void {
    if (this.thunderTimer !== null) {
      window.clearTimeout(this.thunderTimer);
      this.thunderTimer = null;
    }
    if (this.thunderStopTimer !== null) {
      window.clearTimeout(this.thunderStopTimer);
      this.thunderStopTimer = null;
    }
  }
}
