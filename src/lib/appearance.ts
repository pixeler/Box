import { useEffect, useState } from 'react';
import { updateKeyboardTheme, updateStatusBarTheme } from './capacitor';

export type SurfaceMode = 'dark-sidebar' | 'light-sidebar' | 'dark' | 'light';
export type DepthLevel = 'off' | 'low' | 'medium' | 'high';
export type TextScale = 'sm' | 'md' | 'lg';
export type FontChoice = 'estedad' | 'dana' | 'pishkhan' | 'system';
export type PrimaryColorId =
  | 'default'
  | 'coral'
  | 'orange'
  | 'amber'
  | 'emerald'
  | 'teal'
  | 'blue'
  | 'indigo'
  | 'purple'
  | 'rose'
  | 'slate';

export const PRIMARY_COLORS: {
  id: PrimaryColorId;
  label: string;
  hex: string;
  hsl: string;
  fgHsl: string;
}[] = [
  { id: 'default', label: 'پیش‌فرض تم', hex: '', hsl: '', fgHsl: '' },
  { id: 'coral', label: 'مرجانی', hex: '#ef5336', hsl: '10 85% 57%', fgHsl: '0 0% 100%' },
  { id: 'orange', label: 'نارنجی', hex: '#f97316', hsl: '25 95% 53%', fgHsl: '0 0% 100%' },
  { id: 'amber', label: 'کهربایی', hex: '#eab308', hsl: '45 93% 47%', fgHsl: '0 0% 10%' },
  { id: 'emerald', label: 'زمردی', hex: '#22c55e', hsl: '142 71% 45%', fgHsl: '0 0% 100%' },
  { id: 'teal', label: 'فیروزه‌ای', hex: '#14b8a6', hsl: '173 80% 40%', fgHsl: '0 0% 100%' },
  { id: 'blue', label: 'آبی', hex: '#3b82f6', hsl: '217 91% 60%', fgHsl: '0 0% 100%' },
  { id: 'indigo', label: 'نیلی', hex: '#6366f1', hsl: '239 84% 67%', fgHsl: '0 0% 100%' },
  { id: 'purple', label: 'بنفش', hex: '#a855f7', hsl: '271 91% 65%', fgHsl: '0 0% 100%' },
  { id: 'rose', label: 'سرخابی', hex: '#f43f5e', hsl: '350 89% 60%', fgHsl: '0 0% 100%' },
  { id: 'slate', label: 'خاکستری', hex: '#71717a', hsl: '240 5% 46%', fgHsl: '0 0% 100%' },
];

export interface AppearanceSettings {
  surface: SurfaceMode;
  depth: DepthLevel;
  textScale: TextScale;
  font: FontChoice;
  displayHeadingFont: boolean;
  primaryColor: PrimaryColorId;
}

export type SidebarNavId =
  | 'tasks'
  | 'upcoming'
  | 'habits'
  | 'calendar'
  | 'notes'
  | 'boxes'
  | 'tags'
  | 'views'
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
  dayStartHour: number;
  dayEndHour: number;
  openIn: 'panel' | 'fullscreen' | 'modal';
  autoArchiveDays: 0 | 7 | 14 | 30;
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
  font: 'dana',
  displayHeadingFont: true,
  primaryColor: 'default',
};

export const DEFAULT_SIDEBAR_CONFIG: SidebarConfig = {
  visibleNav: {
    tasks: true,
    upcoming: true,
    habits: false,
    calendar: true,
    notes: true,
    boxes: true,
    tags: false,
    views: false,
    collections: false,
    saved: false,
    focus: false,
  },
  sections: [
    { id: 'pinned', visible: true },
    { id: 'recents', visible: true },
  ],
};

export const DEFAULT_GENERAL_PREFS: GeneralPreferences = {
  weekStart: 'sat',
  timeFormat: '24h',
  dayStartHour: 8,
  dayEndHour: 22,
  openIn: 'panel',
  autoArchiveDays: 0,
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
      font:
        parsed.font === 'estedad' ||
        parsed.font === 'dana' ||
        parsed.font === 'pishkhan' ||
        parsed.font === 'system'
          ? parsed.font
          : 'dana',
      displayHeadingFont:
        typeof (parsed as any).displayHeadingFont === 'boolean'
          ? (parsed as any).displayHeadingFont
          : true,
      primaryColor: PRIMARY_COLORS.some((c) => c.id === (parsed as any).primaryColor)
        ? ((parsed as any).primaryColor as PrimaryColorId)
        : DEFAULT_APPEARANCE.primaryColor,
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
  root.setAttribute('data-heading-font', settings.displayHeadingFont ? 'display' : 'inherit');

  const chosenColor = PRIMARY_COLORS.find((c) => c.id === settings.primaryColor);
  if (chosenColor && chosenColor.id !== 'default' && chosenColor.hsl) {
    root.style.setProperty('--primary', chosenColor.hsl);
    root.style.setProperty('--primary-foreground', chosenColor.fgHsl);
    root.style.setProperty('--ring', chosenColor.hsl);
  } else {
    root.style.removeProperty('--primary');
    root.style.removeProperty('--primary-foreground');
    root.style.removeProperty('--ring');
  }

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
      habits: parsed.visibleNav?.habits ?? false,
      calendar: parsed.visibleNav?.calendar ?? true,
      notes: parsed.visibleNav?.notes ?? true,
      boxes: parsed.visibleNav?.boxes ?? true,
      tags: parsed.visibleNav?.tags ?? false,
      views: parsed.visibleNav?.views ?? false,
      collections: parsed.visibleNav?.collections ?? false,
      saved: parsed.visibleNav?.saved ?? false,
      focus: parsed.visibleNav?.focus ?? false,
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
      dayStartHour:
        typeof parsed.dayStartHour === 'number' && parsed.dayStartHour >= 4 && parsed.dayStartHour <= 14
          ? parsed.dayStartHour
          : DEFAULT_GENERAL_PREFS.dayStartHour,
      dayEndHour:
        typeof parsed.dayEndHour === 'number' && parsed.dayEndHour >= 16 && parsed.dayEndHour <= 24
          ? parsed.dayEndHour
          : DEFAULT_GENERAL_PREFS.dayEndHour,
      openIn:
        parsed.openIn === 'fullscreen' || parsed.openIn === 'modal'
          ? parsed.openIn
          : 'panel',
      autoArchiveDays:
        parsed.autoArchiveDays === 7 || parsed.autoArchiveDays === 14 || parsed.autoArchiveDays === 30
          ? parsed.autoArchiveDays
          : 0,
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
