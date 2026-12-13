import type { ThemeId } from '@/lib/theme';

export type SettingsSection =
  | 'main'
  | 'theme'
  | 'wallpaper'
  | 'ambient'
  | 'backup'
  | 'about'
  | 'changelog'
  | 'feedback'
  | 'account'
  | 'ai';

export interface ProfileViewProps {
  currentWallpaper: string;
  onWallpaperChange: (wpId: string) => void;
  currentTheme?: ThemeId;
  onThemeChange?: (themeId: ThemeId) => void;
  onOpenSearch: () => void;
  glassBackground?: boolean;
  onGlassBackgroundChange?: (enabled: boolean) => void;
  glassOpacity?: number;
  onGlassOpacityChange?: (opacity: number) => void;
  desktopPosition?: 'right' | 'center' | 'left';
  onDesktopPositionChange?: (pos: 'right' | 'center' | 'left') => void;
  enableDaySections?: boolean;
  onEnableDaySectionsChange?: (enabled: boolean) => void;
  dailyTaskGoal?: number;
  onDailyTaskGoalChange?: (goal: number) => void;
  onOpenAuthModal?: () => void;
  onBackToToday?: () => void;
  /** Opens the settings window directly on one of its sub-pages. */
  initialSection?: SettingsSection;
  /** 'page' fills the mobile tab; 'panel' is the desktop settings side panel. */
  variant?: 'page' | 'panel';
}
