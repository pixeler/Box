import { useEffect, useState } from 'react';
import { updateKeyboardTheme, updateStatusBarTheme } from './capacitor';

export type SurfaceMode = 'dark-sidebar' | 'light-sidebar' | 'dark' | 'light';
export type DepthLevel = 'off' | 'low' | 'medium' | 'high';
export type TextScale = 'sm' | 'md' | 'lg';
export type FontChoice = 'estedad' | 'dana';

export interface AppearanceSettings {
  surface: SurfaceMode;
  depth: DepthLevel;
  textScale: TextScale;
  font: FontChoice;
  /** Darvish is only for titles; the body text keeps the chosen app font. */
  darvishTitles: boolean;
}

export type SidebarNavId =
  | 'tasks'
  | 'upcoming'
  | 'calendar'
  | 'notes'
  | 'boxes'
  | 'tags'
  | 'collections'
  | 'saved'
  | 'focus';

export type SidebarSectionId = 'pinned' | 'recents';

export interface SidebarSectionConfig {
  id: SidebarSectionId;
  visible: boolean;
}

export interface SidebarConfig {
  visibleNav: Record<SidebarNavId, boolean>;
  sections: SidebarSectionConfig[];
}

export type StartViewId = 'day' | 'upcoming' | 'notebook' | 'boxes';

export interface GeneralPreferences {
  weekStart: 'sat' | 'sun' | 'mon';
  timeFormat: '24h' | '12h';
  autoRollover: boolean;
  defaultStartView: StartViewId;
  showSidebarCounts: boolean;
  completionSound: boolean;
  browserNotifications: boolean;
  morningSummary: boolean;
}

const APPEARANCE_KEY = 'box:appearance_v2';
const LEGACY_APPEARANCE_KEY = 'box:appearance_v1';
const SIDEBAR_CONFIG_KEY = 'box:sidebar_config_v2';
const GENERAL_PREFS_KEY = 'box:general_prefs_v2';

const APPEARANCE_EVENT = 'box:appearance-change';
const SIDEBAR_EVENT = 'box:sidebar-config-change';
const GENERAL_EVENT = 'box:general-prefs-change';

export const DEFAULT_APPEARANCE: AppearanceSettings = {
  surface: 'dark-sidebar',
  depth: 'medium',
  textScale: 'md',
  font: 'estedad',
  darvishTitles: true,
};

export const DEFAULT_SIDEBAR_CONFIG: SidebarConfig = {
  visibleNav: {
    tasks: true,
    upcoming: true,
    calendar: true,
    notes: true,
    boxes: true,
    tags: true,
    collections: true,
    saved: true,
    focus: true,
  },
  sections: [
    { id: 'pinned', visible: true },
    { id: 'recents', visible: true },
  ],
};

export const DEFAULT_GENERAL_PREFS: GeneralPreferences = {
  weekStart: 'sat',
  timeFormat: '24h',
  autoRollover: true,
  defaultStartView: 'day',
  showSidebarCounts: true,
  completionSound: true,
  browserNotifications: false,
  morningSummary: true,
};

function parseSurface(raw: unknown): SurfaceMode {
  if (raw === 'dark-sidebar' || raw === 'split') return 'dark-sidebar';
  if (raw === 'light-sidebar') return 'light-sidebar';
  if (raw === 'dark') return 'dark';
  if (raw === 'light') return 'light';
  return DEFAULT_APPEARANCE.surface;
}

export function getStoredAppearance(): AppearanceSettings {
  if (typeof window === 'undefined') return DEFAULT_APPEARANCE;
  try {
    const raw =
      localStorage.getItem(APPEARANCE_KEY) ?? localStorage.getItem(LEGACY_APPEARANCE_KEY);
    if (!raw) {
      const legacyTheme = localStorage.getItem('second_brain_theme');
      if (legacyTheme) {
        const isLight =
          legacyTheme.includes('light') ||
          legacyTheme === 'retro-keyboard' ||
          legacyTheme === 'rose-pine-dawn';
        return {
          ...DEFAULT_APPEARANCE,
          surface: isLight ? 'light' : 'dark',
        };
      }
      return DEFAULT_APPEARANCE;
    }
    const parsed = JSON.parse(raw) as Partial<AppearanceSettings> & { surface?: string };
    return {
      surface: parseSurface(parsed.surface),
      depth:
        parsed.depth === 'off' ||
        parsed.depth === 'low' ||
        parsed.depth === 'medium' ||
        parsed.depth === 'high'
          ? parsed.depth
          : DEFAULT_APPEARANCE.depth,
      textScale:
        parsed.textScale === 'sm' || parsed.textScale === 'md' || parsed.textScale === 'lg'
          ? parsed.textScale
          : DEFAULT_APPEARANCE.textScale,
      font: parsed.font === 'dana' ? 'dana' : DEFAULT_APPEARANCE.font,
      darvishTitles: typeof parsed.darvishTitles === 'boolean' ? parsed.darvishTitles : true,
    };
  } catch {
    return DEFAULT_APPEARANCE;
  }
}

export function applyAppearance(settings: AppearanceSettings): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;

  root.setAttribute('data-surface', settings.surface);
  root.setAttribute('data-depth', settings.depth);
  root.setAttribute('data-text-scale', settings.textScale);
  root.setAttribute('data-font', settings.font);
  root.setAttribute('data-darvish-titles', settings.darvishTitles ? 'on' : 'off');

  // Main surface dark vs light drives Tailwind's `.dark` class
  const isMainDark = settings.surface === 'dark' || settings.surface === 'light-sidebar';
  if (isMainDark) {
    root.classList.add('dark');
  } else {
    root.classList.remove('dark');
  }

  // Sync meta theme-color & Capacitor status bar with outer shell chrome
  const chromeDark = settings.surface === 'dark' || settings.surface === 'dark-sidebar';
  const chromeColor = chromeDark ? '#111015' : '#f4f3ef';
  const statusBarMode = chromeDark ? 'dark' : 'light';
  try {
    let meta = document.querySelector('meta[name="theme-color"]');
    if (!meta) {
      meta = document.createElement('meta');
      meta.setAttribute('name', 'theme-color');
      document.head.appendChild(meta);
    }
    meta.setAttribute('content', chromeColor);
  } catch {}
  updateStatusBarTheme(statusBarMode, chromeColor).catch(() => {});
  updateKeyboardTheme(isMainDark ? 'dark' : 'light').catch(() => {});
}

export function saveAppearance(next: AppearanceSettings): void {
  try {
    localStorage.setItem(APPEARANCE_KEY, JSON.stringify(next));
  } catch {}
  applyAppearance(next);
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(APPEARANCE_EVENT, { detail: next }));
  }
}

export function useAppearance(): [AppearanceSettings, (patch: Partial<AppearanceSettings>) => void] {
  const [settings, setSettings] = useState<AppearanceSettings>(() => getStoredAppearance());

  useEffect(() => {
    const onChange = (e: Event) => {
      const detail = (e as CustomEvent<AppearanceSettings>).detail;
      if (detail) setSettings(detail);
      else setSettings(getStoredAppearance());
    };
    window.addEventListener(APPEARANCE_EVENT, onChange);
    return () => window.removeEventListener(APPEARANCE_EVENT, onChange);
  }, []);

  const update = (patch: Partial<AppearanceSettings>) => {
    const next: AppearanceSettings = { ...settings, ...patch };
    setSettings(next);
    saveAppearance(next);
  };

  return [settings, update];
}

export function getStoredSidebarConfig(): SidebarConfig {
  if (typeof window === 'undefined') return DEFAULT_SIDEBAR_CONFIG;
  try {
    const raw =
      localStorage.getItem(SIDEBAR_CONFIG_KEY) ??
      localStorage.getItem('box:sidebar_config_v1');
    if (!raw) return DEFAULT_SIDEBAR_CONFIG;
    const parsed = JSON.parse(raw) as Partial<SidebarConfig>;
    const visibleNav: Record<SidebarNavId, boolean> = {
      tasks: parsed.visibleNav?.tasks ?? true,
      upcoming: parsed.visibleNav?.upcoming ?? true,
      calendar: parsed.visibleNav?.calendar ?? true,
      notes: parsed.visibleNav?.notes ?? true,
      boxes: parsed.visibleNav?.boxes ?? true,
      tags: parsed.visibleNav?.tags ?? true,
      collections: parsed.visibleNav?.collections ?? true,
      saved: parsed.visibleNav?.saved ?? true,
      focus: parsed.visibleNav?.focus ?? true,
    };
    const validIds: SidebarSectionId[] = ['pinned', 'recents'];
    const incoming = Array.isArray(parsed.sections) ? parsed.sections : [];
    const seen = new Set<SidebarSectionId>();
    const sections: SidebarSectionConfig[] = [];
    for (const sec of incoming) {
      if (sec && validIds.includes(sec.id) && !seen.has(sec.id)) {
        seen.add(sec.id);
        sections.push({ id: sec.id, visible: sec.visible !== false });
      }
    }
    for (const id of validIds) {
      if (!seen.has(id)) sections.push({ id, visible: true });
    }
    return { visibleNav, sections };
  } catch {
    return DEFAULT_SIDEBAR_CONFIG;
  }
}

export function saveSidebarConfig(next: SidebarConfig): void {
  try {
    localStorage.setItem(SIDEBAR_CONFIG_KEY, JSON.stringify(next));
  } catch {}
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(SIDEBAR_EVENT, { detail: next }));
  }
}

export function useSidebarConfig(): [SidebarConfig, (next: SidebarConfig) => void] {
  const [config, setConfig] = useState<SidebarConfig>(() => getStoredSidebarConfig());

  useEffect(() => {
    const onChange = (e: Event) => {
      const detail = (e as CustomEvent<SidebarConfig>).detail;
      if (detail) setConfig(detail);
      else setConfig(getStoredSidebarConfig());
    };
    window.addEventListener(SIDEBAR_EVENT, onChange);
    return () => window.removeEventListener(SIDEBAR_EVENT, onChange);
  }, []);

  const update = (next: SidebarConfig) => {
    setConfig(next);
    saveSidebarConfig(next);
  };

  return [config, update];
}

export function getStoredGeneralPrefs(): GeneralPreferences {
  if (typeof window === 'undefined') return DEFAULT_GENERAL_PREFS;
  try {
    const raw =
      localStorage.getItem(GENERAL_PREFS_KEY) ??
      localStorage.getItem('box:general_prefs_v1');
    if (!raw) return DEFAULT_GENERAL_PREFS;
    const parsed = JSON.parse(raw) as Partial<GeneralPreferences>;
    return {
      weekStart:
        parsed.weekStart === 'mon' || parsed.weekStart === 'sun' ? parsed.weekStart : 'sat',
      timeFormat: parsed.timeFormat === '12h' ? '12h' : '24h',
      autoRollover: parsed.autoRollover !== false,
      defaultStartView:
        parsed.defaultStartView === 'upcoming' ||
        parsed.defaultStartView === 'notebook' ||
        parsed.defaultStartView === 'boxes'
          ? parsed.defaultStartView
          : 'day',
      showSidebarCounts: parsed.showSidebarCounts !== false,
      completionSound: parsed.completionSound !== false,
      browserNotifications: Boolean(parsed.browserNotifications),
      morningSummary: parsed.morningSummary !== false,
    };
  } catch {
    return DEFAULT_GENERAL_PREFS;
  }
}

export function saveGeneralPrefs(next: GeneralPreferences): void {
  try {
    localStorage.setItem(GENERAL_PREFS_KEY, JSON.stringify(next));
  } catch {}
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(GENERAL_EVENT, { detail: next }));
  }
}

export function useGeneralPrefs(): [
  GeneralPreferences,
  (patch: Partial<GeneralPreferences>) => void
] {
  const [prefs, setPrefs] = useState<GeneralPreferences>(() => getStoredGeneralPrefs());

  useEffect(() => {
    const onChange = (e: Event) => {
      const detail = (e as CustomEvent<GeneralPreferences>).detail;
      if (detail) setPrefs(detail);
      else setPrefs(getStoredGeneralPrefs());
    };
    window.addEventListener(GENERAL_EVENT, onChange);
    return () => window.removeEventListener(GENERAL_EVENT, onChange);
  }, []);

  const update = (patch: Partial<GeneralPreferences>) => {
    const next: GeneralPreferences = { ...prefs, ...patch };
    setPrefs(next);
    saveGeneralPrefs(next);
  };

  return [prefs, update];
}
