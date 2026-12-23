import { updateStatusBarTheme, updateKeyboardTheme } from './capacitor';

export type ThemeId =
  // Product themes
  | 'gravity-dark'
  | 'claude-dark'
  | 'claude-light'
  // Legacy dark themes
  | 'default-dark'
  | 'github-dark'
  | 'miku-dark'
  | 'caffeine-dark'
  | 'rose-pine-dark'
  | 'dracula-dark'
  | 'one-dark'
  | 'nord-dark'
  | 'tokyo-night'
  // Light themes
  | 'default-light'
  | 'sky-light'
  | 'github-light'
  | 'retro-keyboard'
  | 'solarized-light'
  | 'one-light'
  | 'nord-light'
  | 'rose-pine-dawn';

export type ThemeMode = 'dark' | 'light';

export interface ThemeConfig {
  id: ThemeId;
  name: string;
  nameEn: string;
  mode: ThemeMode;
  description: string;
  previewColors: {
    bg: string;
    card: string;
    border: string;
    text: string;
    accent: string;
  };
}

export const THEMES: ThemeConfig[] = [
  // --- Dark themes (5 curated) ---
  {
    id: 'gravity-dark',
    name: 'جاذبه',
    nameEn: 'Gravity',
    mode: 'dark',
    description: 'سیاه عمیق آنتی‌گراویتی با سایدبار زغالی و خطوط دقیق',
    previewColors: {
      bg: '#070709',
      card: '#111015',
      border: '#27262b',
      text: '#efeff4',
      accent: '#528ff5',
    },
  },
  {
    id: 'claude-dark',
    name: 'جعبه',
    nameEn: 'Box Dark',
    mode: 'dark',
    description: 'پالت خنثی و آرام با اکسنت خاک‌رسی',
    previewColors: {
      bg: '#0a0a0a',
      card: '#171717',
      border: '#2b2b2b',
      text: '#f2f2f2',
      accent: '#c67c63',
    },
  },
  {
    id: 'caffeine-dark',
    name: 'کافئین',
    nameEn: 'Caffeine',
    mode: 'dark',
    description: 'پالت گرم قهوه و اسپرسو با اکسنت کاراملی',
    previewColors: {
      bg: '#181412',
      card: '#241e1a',
      border: '#3c322b',
      text: '#f2eae4',
      accent: '#d48b46',
    },
  },
  {
    id: 'rose-pine-dark',
    name: 'رز پاین',
    nameEn: 'Rosé Pine',
    mode: 'dark',
    description: 'بیس ملایم کاجی، متن مه‌آلود و اکسنت صورتی',
    previewColors: {
      bg: '#191724',
      card: '#1f1d2e',
      border: '#393552',
      text: '#e0def4',
      accent: '#eb6f92',
    },
  },
  {
    id: 'github-dark',
    name: 'گیت‌هاب تیره',
    nameEn: 'GitHub Dark',
    mode: 'dark',
    description: 'پس‌زمینه زغالی کلاسیک با اکسنت آبی',
    previewColors: {
      bg: '#0d1117',
      card: '#161b22',
      border: '#30363d',
      text: '#e6edf3',
      accent: '#58a6ff',
    },
  },

  // --- Light themes (5 curated) ---
  {
    id: 'claude-light',
    name: 'جعبه روشن',
    nameEn: 'Box Light',
    mode: 'light',
    description: 'کاغذ گرم، سطوح تمیز و اکسنت خاک‌رسی',
    previewColors: {
      bg: '#faf9f5',
      card: '#ffffff',
      border: '#e3e0d5',
      text: '#141413',
      accent: '#b45235',
    },
  },
  {
    id: 'default-light',
    name: 'کلاسیک روشن',
    nameEn: 'Classic Light',
    mode: 'light',
    description: 'تم مینیمال و خنثی سفید و مشکی',
    previewColors: {
      bg: '#ffffff',
      card: '#ffffff',
      border: '#e4e4e7',
      text: '#09090b',
      accent: '#18181b',
    },
  },
  {
    id: 'sky-light',
    name: 'آسمان',
    nameEn: 'Sky Light',
    mode: 'light',
    description: 'سطوح ملایم و اکسنت فیروزه‌ای لاجوردی',
    previewColors: {
      bg: '#f0f7ff',
      card: '#ffffff',
      border: '#bae6fd',
      text: '#0c2a4d',
      accent: '#0284c7',
    },
  },
  {
    id: 'retro-keyboard',
    name: 'کاغذی',
    nameEn: 'Paper Retro',
    mode: 'light',
    description: 'تم گرم کرم و پاتی با حس کلاسیک',
    previewColors: {
      bg: '#ede8dd',
      card: '#f8f5ee',
      border: '#d3cab9',
      text: '#2e2a25',
      accent: '#c0392b',
    },
  },
  {
    id: 'rose-pine-dawn',
    name: 'سپیده‌دم',
    nameEn: 'Rosé Pine Dawn',
    mode: 'light',
    description: 'کاغذ کرم پاستلی با اکسنت تمشکی مات',
    previewColors: {
      bg: '#faf4ed',
      card: '#ffffff',
      border: '#f2e9de',
      text: '#575279',
      accent: '#b4637a',
    },
  },
];

export const DARK_THEMES = THEMES.filter((t) => t.mode === 'dark');
export const LIGHT_THEMES = THEMES.filter((t) => t.mode === 'light');

/**
 * Themes that carry the soft-surface motion family (arrive, settle, leave).
 * Everything not listed keeps the older, instant behaviour; the list is the
 * single place to widen the treatment during the rollout.
 */
export const SOFT_MOTION_THEMES: ThemeId[] = ['gravity-dark'];

export function isSoftMotionTheme(themeId: string | null | undefined): boolean {
  if (typeof document !== 'undefined') {
    const depth = document.documentElement.getAttribute('data-depth');
    if (depth) return depth !== 'off';
  }
  return SOFT_MOTION_THEMES.includes((themeId ?? '') as ThemeId);
}

const STORAGE_KEY = 'second_brain_theme';
const THEME_MIGRATION_KEY = 'second_brain_theme_migrated_to_claude';
const LEGACY_THEME_KEY = 'second_brain_theme_legacy';

function getSystemTheme(): ThemeId {
  if (typeof window === 'undefined') return 'claude-dark';
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches
    ? 'claude-dark'
    : 'claude-light';
}

/**
 * Reads the theme once and migrates the old palette family to the new Claude
 * pair by its light/dark mode. The old value is kept for rollback and the
 * migration only runs once, so a deliberate legacy choice is not overwritten.
 */
export function getStoredTheme(): ThemeId {
  if (typeof window === 'undefined') return 'claude-dark';

  const saved = localStorage.getItem(STORAGE_KEY) as ThemeId | null;
  if (saved === 'claude-dark' || saved === 'claude-light') return saved;

  const alreadyMigrated = localStorage.getItem(THEME_MIGRATION_KEY) === 'true';

  if (saved && !alreadyMigrated) {
    const legacy = THEMES.find((theme) => theme.id === saved);
    const next: ThemeId = legacy?.mode === 'light' ? 'claude-light' : 'claude-dark';
    localStorage.setItem(LEGACY_THEME_KEY, saved);
    localStorage.setItem(THEME_MIGRATION_KEY, 'true');
    localStorage.setItem(STORAGE_KEY, next);
    return next;
  }

  if (saved && THEMES.some((theme) => theme.id === saved)) {
    // A legacy theme explicitly chosen after migration. It stays available
    // until the legacy palette is removed at the end of the redesign.
    return saved;
  }

  const next = getSystemTheme();
  localStorage.setItem(STORAGE_KEY, next);
  localStorage.setItem(THEME_MIGRATION_KEY, 'true');
  return next;
}

export function applyTheme(themeId: ThemeId) {
  if (typeof document === 'undefined') return;
  const config = THEMES.find((t) => t.id === themeId) || THEMES[0];
  const root = document.documentElement;

  // Set data-theme attribute
  root.setAttribute('data-theme', themeId);
  root.style.backgroundColor = config.previewColors.bg;

  // Toggle .dark class
  if (config.mode === 'dark') {
    root.classList.add('dark');
  } else {
    root.classList.remove('dark');
  }

  // The selected calendar day sits two shades below the card surface, so the
  // task cards drawn on top of it keep reading as raised. Derived from the
  // theme's own card lightness instead of hard-coding a colour per theme.
  try {
    const cardToken = getComputedStyle(root).getPropertyValue('--card').trim();
    const [hue, saturation, rawLightness] = cardToken.split(/[\s,/]+/);
    const lightness = parseFloat(rawLightness);
    if (Number.isFinite(lightness)) {
      const step = lightness > 50 ? 5 : 3;
      const nextLightness = Math.min(100, Math.max(0, lightness - step));
      root.style.setProperty(
        '--cell-selected',
        `hsl(${hue} ${saturation} ${nextLightness}%)`
      );
    }
  } catch {}

  // Update browser & mobile address bar / system chrome color
  try {
    let metaThemeColor = document.querySelector('meta[name="theme-color"]');
    if (!metaThemeColor) {
      metaThemeColor = document.createElement('meta');
      metaThemeColor.setAttribute('name', 'theme-color');
      document.head.appendChild(metaThemeColor);
    }
    metaThemeColor.setAttribute('content', config.previewColors.card);
  } catch {}

  // Update native status bar (icons and background) and keyboard theme
  updateStatusBarTheme(config.mode, config.previewColors.card).catch(() => {});
  updateKeyboardTheme(config.mode).catch(() => {});

  // Save to localStorage
  try {
    localStorage.setItem(STORAGE_KEY, themeId);
  } catch (e) {
    console.error('Failed to save theme to localStorage', e);
  }
}

export function isDarkMode(themeId: ThemeId): boolean {
  const config = THEMES.find((t) => t.id === themeId);
  return config?.mode === 'dark';
}
