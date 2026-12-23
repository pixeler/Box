import React, { useEffect, useMemo, useRef, useState } from 'react';
import { hasSampleWorkspace, clearSampleWorkspace } from '@/lib/seed';
import {
  taskRepo,
  noteRepo,
  tagRepo,
  entryRepo,
  eventRepo,
  boxRepo,
  type ExportData,
} from '@/repositories';
import { toPersianDigits } from '@/lib/jalali';
import { cn } from '@/lib/utils';
import { Switch } from '@/components/ui/switch';
import { Segmented } from '@/components/ui/segmented';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/lib/auth';
import { isDemoMode } from '@/lib/demoMode';
import { enterDemoMode, exitDemoMode } from '@/lib/demoWorkspace';
import { syncManager } from '@/lib/sync';
import {
  DARK_THEMES,
  LIGHT_THEMES,
  THEMES,
  isDarkMode,
  type ThemeId,
} from '@/lib/theme';
import {
  DEFAULT_SIDEBAR_CONFIG,
  PRIMARY_COLORS,
  useAppearance,
  useGeneralPrefs,
  useSidebarConfig,
  type DepthLevel,
  type FontChoice,
  type SidebarNavId,
  type StartViewId,
  type SurfaceMode,
  type TextScale,
} from '@/lib/appearance';
import { AssistantSettings } from '@/components/assistant/AssistantSettings';
import { toast } from '@/lib/toast';
import { shortcutLabel } from '@/lib/platform';
import {
  RiSettings3Line,
  RiPaletteLine,
  RiLayoutRightLine,
  RiNotification3Line,
  RiSparklingLine,
  RiUserLine,
  RiDatabase2Line,
  RiKeyboardLine,
  RiInformationLine,
  RiCheckLine,
  RiArrowUpSLine,
  RiArrowDownSLine,
  RiDownload2Line,
  RiUpload2Line,
  RiLogoutBoxRLine,
  RiLoginBoxLine,
  RiRefreshLine,
  RiPlayCircleLine,
} from '@remixicon/react';
import type { SettingsSection } from '@/components/profile/settingsTypes';

export type ModernSettingsTab =
  | 'general'
  | 'appearance'
  | 'sidebar'
  | 'notifications'
  | 'ai'
  | 'account'
  | 'backup'
  | 'shortcuts'
  | 'about';

export function normalizeSettingsTab(section?: SettingsSection): ModernSettingsTab {
  switch (section) {
    case 'theme':
    case 'wallpaper':
      return 'appearance';
    case 'ai':
      return 'ai';
    case 'account':
      return 'account';
    case 'backup':
      return 'backup';
    case 'about':
    case 'changelog':
    case 'feedback':
      return 'about';
    default:
      return 'general';
  }
}

export interface SettingsViewProps {
  currentTheme?: ThemeId;
  onThemeChange?: (themeId: ThemeId) => void;
  enableDaySections?: boolean;
  onEnableDaySectionsChange?: (enabled: boolean) => void;
  dailyTaskGoal?: number;
  onDailyTaskGoalChange?: (goal: number) => void;
  onOpenAuthModal?: () => void;
  initialSection?: SettingsSection;
}

const CATEGORIES: Array<{
  id: ModernSettingsTab;
  label: string;
  icon: React.ElementType;
  group: 'workspace' | 'system';
}> = [
  { id: 'general', label: 'عمومی', icon: RiSettings3Line, group: 'workspace' },
  { id: 'appearance', label: 'ظاهر و تم', icon: RiPaletteLine, group: 'workspace' },
  { id: 'sidebar', label: 'سایدبار', icon: RiLayoutRightLine, group: 'workspace' },
  { id: 'notifications', label: 'اعلان‌ها', icon: RiNotification3Line, group: 'workspace' },
  { id: 'ai', label: 'هوش مصنوعی', icon: RiSparklingLine, group: 'workspace' },
  { id: 'account', label: 'حساب و همگام‌سازی', icon: RiUserLine, group: 'system' },
  { id: 'backup', label: 'پشتیبان‌گیری', icon: RiDatabase2Line, group: 'system' },
  { id: 'shortcuts', label: 'میانبرها', icon: RiKeyboardLine, group: 'system' },
  { id: 'about', label: 'درباره جعبه', icon: RiInformationLine, group: 'system' },
];

const SettingsSwitch: React.FC<{
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
}> = ({ checked, onChange, label }) => (
  <Switch checked={checked} onChange={onChange} label={label} size="sm" />
);

const SectionCard: React.FC<{
  title?: string;
  description?: string;
  children: React.ReactNode;
}> = ({ title, description, children }) => (
  <div className="space-y-2">
    {(title || description) && (
      <div className="px-0.5">
        {title && <h3 className="text-[11.5px] font-semibold text-foreground">{title}</h3>}
        {description && (
          <p className="mt-0.5 text-[11px] leading-relaxed text-muted-foreground">{description}</p>
        )}
      </div>
    )}
    <div className="divide-y divide-border/55 overflow-hidden rounded-xl border border-border/65 bg-card/70">
      {children}
    </div>
  </div>
);

const SettingRow: React.FC<{
  title: string;
  description?: string;
  control: React.ReactNode;
}> = ({ title, description, control }) => (
  <div className="flex flex-col gap-2.5 px-3.5 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
    <div className="min-w-0 sm:flex-1">
      <div className="text-[12.5px] font-medium text-foreground">{title}</div>
      {description && (
        <div className="mt-0.5 text-[11px] leading-relaxed text-muted-foreground">
          {description}
        </div>
      )}
    </div>
    <div className="shrink-0">{control}</div>
  </div>
);

const SegmentedControl = <T extends string>({
  value,
  options,
  onChange,
  ariaLabel = 'انتخاب گزینه',
}: {
  value: T;
  options: Array<{ id: T; label: string }>;
  onChange: (next: T) => void;
  ariaLabel?: string;
}) => (
  <Segmented
    ariaLabel={ariaLabel}
    variant="boxed"
    value={value}
    onChange={onChange}
    items={options.map((opt) => ({ value: opt.id, label: opt.label }))}
  />
);

const SurfacePreviewCard: React.FC<{
  mode: SurfaceMode;
  label: string;
  sublabel: string;
  active: boolean;
  onClick: () => void;
}> = ({ mode, label, sublabel, active, onClick }) => {
  const sidebarDark = mode === 'dark-sidebar' || mode === 'dark';
  const mainDark = mode === 'dark' || mode === 'light-sidebar';

  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        'group flex flex-col gap-2 rounded-xl border p-2.5 text-right transition-all cursor-pointer',
        active
          ? 'border-ring bg-secondary/45 ring-1 ring-ring/40'
          : 'border-border/65 bg-card/50 hover:border-border hover:bg-secondary/25'
      )}
    >
      {/* Mini app-window preview (RTL: sidebar on right, main surface on left) */}
      <div className="relative flex h-14 w-full overflow-hidden rounded-lg border border-border/70">
        <div
          className={cn(
            'flex w-[32%] flex-col gap-1 p-1.5',
            sidebarDark ? 'bg-[#121116]' : 'bg-[#f1f0eb]'
          )}
        >
          <div
            className={cn(
              'h-1.5 w-5 rounded-full',
              sidebarDark ? 'bg-white/30' : 'bg-black/20'
            )}
          />
          <div
            className={cn(
              'h-1.5 w-7 rounded-full',
              sidebarDark ? 'bg-white/15' : 'bg-black/12'
            )}
          />
          <div
            className={cn(
              'h-1.5 w-6 rounded-full',
              sidebarDark ? 'bg-white/12' : 'bg-black/10'
            )}
          />
        </div>
        <div
          className={cn(
            'flex flex-1 flex-col gap-1.5 p-1.5',
            mainDark ? 'bg-[#09090d]' : 'bg-[#fbfaf7]'
          )}
        >
          <div
            className={cn(
              'h-3.5 w-full rounded',
              mainDark ? 'bg-[#17161e]' : 'bg-white border border-black/5'
            )}
          />
          <div className="flex gap-1">
            <div
              className={cn(
                'h-5 flex-1 rounded',
                mainDark ? 'bg-[#17161e]' : 'bg-white border border-black/5'
              )}
            />
            <div
              className={cn(
                'h-5 flex-1 rounded',
                mainDark ? 'bg-[#17161e]' : 'bg-white border border-black/5'
              )}
            />
          </div>
        </div>
        {active && (
          <span className="absolute left-1.5 top-1.5 flex size-4 items-center justify-center rounded-full bg-foreground text-background shadow-sm">
            <RiCheckLine className="size-2.5" />
          </span>
        )}
      </div>

      <div className="px-0.5">
        <div className="text-[11.5px] font-semibold text-foreground">{label}</div>
        <div className="text-[10px] text-muted-foreground">{sublabel}</div>
      </div>
    </button>
  );
};

export const SettingsView: React.FC<SettingsViewProps> = ({
  currentTheme = 'gravity-dark',
  onThemeChange,
  dailyTaskGoal = 5,
  onDailyTaskGoalChange,
  onOpenAuthModal,
  initialSection,
}) => {
  const [activeTab, setActiveTab] = useState<ModernSettingsTab>(() =>
    normalizeSettingsTab(initialSection)
  );
  const [appearance, updateAppearance] = useAppearance();
  const [sidebarConfig, setSidebarConfig] = useSidebarConfig();
  const [generalPrefs, updateGeneralPrefs] = useGeneralPrefs();
  const { user, signOut } = useAuth();
  const [busyBackup, setBusyBackup] = useState(false);
  const [syncingNow, setSyncingNow] = useState(false);
  const [busyDemo, setBusyDemo] = useState(false);
  const [hasSample, setHasSample] = useState(false);
  const [clearingSample, setClearingSample] = useState(false);
  const demoActive = isDemoMode();
  const backupInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let cancelled = false;
    void hasSampleWorkspace().then((found) => {
      if (!cancelled) setHasSample(found);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleClearSample = async () => {
    setClearingSample(true);
    try {
      const removed = await clearSampleWorkspace();
      setHasSample(false);
      toast.success(
        removed > 0
          ? `${toPersianDigits(removed)} مورد از داده‌های نمونه پاک شد.`
          : 'دادهٔ نمونه‌ای یافت نشد.'
      );
    } finally {
      setClearingSample(false);
    }
  };

  const mainIsDark = appearance.surface === 'dark' || appearance.surface === 'light-sidebar';
  const relevantThemes = mainIsDark ? DARK_THEMES : LIGHT_THEMES;

  const handleSurfaceSelect = (mode: SurfaceMode) => {
    updateAppearance({ surface: mode });
    const targetDark = mode === 'dark' || mode === 'light-sidebar';
    if (onThemeChange && isDarkMode(currentTheme) !== targetDark) {
      onThemeChange(targetDark ? 'gravity-dark' : 'claude-light');
    }
  };

  const navItemsMeta: Array<{ id: SidebarNavId; label: string; desc: string }> = useMemo(
    () => [
      { id: 'tasks', label: 'امروز', desc: 'نمای متمرکز امروز و برنامه روزانه' },
      { id: 'upcoming', label: 'پیش‌رو (Upcoming)', desc: 'نمای ستونی چندروزه با کشیدن و رها کردن' },
      { id: 'habits', label: 'عادت‌ها (Habits)', desc: 'پیگیری عادت‌های روزانه، زنجیره (Streak) و جدول ۷/۱۴ روزه' },
      { id: 'calendar', label: 'تقویم', desc: 'نمای تقویم شمسی هفتگی، ماهانه و سالانه' },
      { id: 'notes', label: 'یادداشت‌ها', desc: 'گالری یکپارچه همه یادداشت‌ها' },
      { id: 'boxes', label: 'باکس‌ها', desc: 'درخت باکس‌ها و ویوهای سفارشی' },
      { id: 'tags', label: 'برچسب‌ها', desc: 'مدیریت و فیلتر برچسب‌ها' },
      { id: 'views', label: 'نماهای سفارشی (Views)', desc: 'فیلتر، گروه‌بندی و چیدمان دلخواه برای درج در یادداشت‌ها' },
      { id: 'collections', label: 'مجموعه‌ها (Collections)', desc: 'جداول سفارشی مثل اشتراک‌ها، گارانتی‌ها، مدارک و هزینه‌ها' },
      { id: 'saved', label: 'ذخیره‌شده‌ها', desc: 'لینک‌ها و مطالب ذخیره برای بعد' },
      { id: 'focus', label: 'تمرکز', desc: 'تایمر پومودورو و صداهای محیطی' },
    ],
    []
  );

  const sectionLabels: Record<'pinned' | 'recents', { title: string; desc: string }> = {
    pinned: { title: 'پین‌شده‌ها', desc: 'موارد و برچسب‌های سنجاق‌شده در سایدبار' },
    recents: { title: 'موارد اخیر', desc: 'آخرین یادداشت‌ها و کارهای ویرایش‌شده' },
  };

  const toggleNav = (id: SidebarNavId, visible: boolean) => {
    setSidebarConfig({
      ...sidebarConfig,
      visibleNav: { ...sidebarConfig.visibleNav, [id]: visible },
    });
  };

  const toggleSection = (id: 'pinned' | 'recents', visible: boolean) => {
    setSidebarConfig({
      ...sidebarConfig,
      sections: sidebarConfig.sections.map((s) => (s.id === id ? { ...s, visible } : s)),
    });
  };

  const moveSection = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= sidebarConfig.sections.length) return;
    const next = [...sidebarConfig.sections];
    const [moved] = next.splice(index, 1);
    next.splice(target, 0, moved);
    setSidebarConfig({ ...sidebarConfig, sections: next });
  };

  const handleExport = async () => {
    setBusyBackup(true);
    try {
      const [tasks, notes, tags, entries, events, boxes] = await Promise.all([
        taskRepo.list(),
        noteRepo.list(),
        tagRepo.listAll(),
        entryRepo.listAll(),
        eventRepo.list(),
        boxRepo.list(),
      ]);
      const payload: ExportData = {
        version: '1.0',
        exportedAt: new Date().toISOString(),
        tasks,
        notes,
        tags,
        entries,
        events,
        boxes,
      };
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `jabe-backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      toast.show('فایل پشتیبان با موفقیت ذخیره شد');
    } catch {
      toast.error('خطا در تهیه فایل پشتیبان');
    } finally {
      setBusyBackup(false);
    }
  };

  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusyBackup(true);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as Partial<ExportData>;
      if (Array.isArray(parsed.boxes)) {
        for (const box of parsed.boxes) await boxRepo.create(box).catch(() => {});
      }
      if (Array.isArray(parsed.tags)) {
        for (const tag of parsed.tags) await tagRepo.create(tag).catch(() => {});
      }
      if (Array.isArray(parsed.notes)) {
        for (const note of parsed.notes) await noteRepo.create(note).catch(() => {});
      }
      if (Array.isArray(parsed.tasks)) {
        for (const task of parsed.tasks) await taskRepo.create(task).catch(() => {});
      }
      toast.show('بازیابی پشتیبان انجام شد');
      window.location.reload();
    } catch {
      toast.error('فایل پشتیبان معتبر نیست');
    } finally {
      setBusyBackup(false);
      e.target.value = '';
    }
  };

  const handleManualSync = async () => {
    setSyncingNow(true);
    try {
      await syncManager.performSync();
      toast.show('همگام‌سازی انجام شد');
    } catch {
      toast.error('خطا در همگام‌سازی');
    } finally {
      setSyncingNow(false);
    }
  };

  // Demo mode swaps in a separate sample database, so the reload is what makes
  // every screen read the demo content instead of the real workspace.
  const handleEnterDemo = async () => {
    setBusyDemo(true);
    try {
      await enterDemoMode();
      window.location.reload();
    } catch (error) {
      console.error('Failed to build the demo workspace:', error);
      toast.error('خطا در آماده‌سازی حالت دمو');
      setBusyDemo(false);
    }
  };

  const handleExitDemo = () => {
    setBusyDemo(true);
    exitDemoMode();
    window.location.reload();
  };

  const workspaceCategories = CATEGORIES.filter((c) => c.group === 'workspace');
  const systemCategories = CATEGORIES.filter((c) => c.group === 'system');

  return (
    <div className="flex h-full min-h-0 flex-col md:flex-row">
      {/* Right category rail (Desktop) / Top horizontal tabs (Mobile) */}
      <nav
        aria-label="دسته‌بندی تنظیمات"
        className="shrink-0 border-b border-border/65 bg-muted/25 p-2.5 md:w-52 md:border-b-0 md:border-e md:p-3.5"
      >
        <div className="flex gap-1 overflow-x-auto pb-0.5 [mask-image:linear-gradient(to_left,black_88%,transparent)] [scrollbar-width:none] md:hidden [&::-webkit-scrollbar]:hidden">
          {CATEGORIES.map((cat) => {
            const Icon = cat.icon;
            const active = activeTab === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setActiveTab(cat.id)}
                className={cn(
                  'inline-flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[12px] font-medium transition-colors cursor-pointer',
                  active
                    ? 'bg-secondary text-foreground'
                    : 'text-muted-foreground hover:bg-secondary/50 hover:text-foreground'
                )}
              >
                <Icon className="size-3.5" />
                <span>{cat.label}</span>
              </button>
            );
          })}
        </div>

        <div className="hidden flex-col gap-5 md:flex">
          <div className="space-y-0.5">
            <div className="px-2.5 pb-1 text-[10px] font-semibold text-muted-foreground/75">
              فضای کار
            </div>
            {workspaceCategories.map((cat) => {
              const Icon = cat.icon;
              const active = activeTab === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setActiveTab(cat.id)}
                  className={cn(
                    'flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-right text-[12.5px] font-medium transition-colors cursor-pointer',
                    active
                      ? 'bg-secondary text-foreground'
                      : 'text-muted-foreground hover:bg-secondary/50 hover:text-foreground'
                  )}
                >
                  <Icon className="size-4 shrink-0 opacity-80" />
                  <span className="truncate">{cat.label}</span>
                </button>
              );
            })}
          </div>

          <div className="space-y-0.5">
            <div className="px-2.5 pb-1 text-[10px] font-semibold text-muted-foreground/75">
              سیستم و حساب
            </div>
            {systemCategories.map((cat) => {
              const Icon = cat.icon;
              const active = activeTab === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setActiveTab(cat.id)}
                  className={cn(
                    'flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-right text-[12.5px] font-medium transition-colors cursor-pointer',
                    active
                      ? 'bg-secondary text-foreground'
                      : 'text-muted-foreground hover:bg-secondary/50 hover:text-foreground'
                  )}
                >
                  <Icon className="size-4 shrink-0 opacity-80" />
                  <span className="truncate">{cat.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </nav>

      {/* Main settings content pane */}
      <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5 sm:px-6 sm:py-6">
        <div className="mx-auto max-w-[780px] space-y-6">
          {activeTab === 'general' && (
            <>
              <div>
                <h2 className="font-darvish text-[18px] font-semibold leading-7 text-foreground">تنظیمات عمومی</h2>
                <p className="mt-0.5 text-[12px] leading-5 text-muted-foreground">
                  نحوه شروع برنامه، زمان، تقویم و جریان انجام کارها
                </p>
              </div>

              <SectionCard title="شروع و نمایش">
                <SettingRow
                  title="صفحه شروع برنامه"
                  description="صفحه‌ای که هنگام باز کردن جعبه نمایش داده می‌شود"
                  control={
                    <SegmentedControl<StartViewId>
                      value={generalPrefs.defaultStartView}
                      onChange={(defaultStartView) => updateGeneralPrefs({ defaultStartView })}
                      options={[
                        { id: 'day', label: 'امروز' },
                        { id: 'upcoming', label: 'پیش‌رو' },
                        { id: 'notebook', label: 'یادداشت‌ها' },
                        { id: 'boxes', label: 'باکس‌ها' },
                      ]}
                    />
                  }
                />
                <SettingRow
                  title="نمایش شمارنده در سایدبار"
                  description="نمایش تعداد کارهای باز کنار آیتم‌های سایدبار"
                  control={
                    <SettingsSwitch
                      checked={generalPrefs.showSidebarCounts}
                      onChange={(showSidebarCounts) => updateGeneralPrefs({ showSidebarCounts })}
                      label="نمایش شمارنده در سایدبار"
                    />
                  }
                />
                <SettingRow
                  title="نحوه باز شدن پیش‌فرض آیتم‌ها"
                  description="انتخاب کنید کارها و یادداشت‌ها به صورت پیش‌فرض کجا باز شوند"
                  control={
                    <SegmentedControl<'panel' | 'fullscreen' | 'modal'>
                      value={generalPrefs.openIn ?? 'panel'}
                      onChange={(openIn) => updateGeneralPrefs({ openIn })}
                      options={[
                        { id: 'panel', label: 'پنل کناری' },
                        { id: 'fullscreen', label: 'تمام‌صفحه' },
                        { id: 'modal', label: 'پنجره شناور' },
                      ]}
                    />
                  }
                />
                <SettingRow
                  title="بایگانی خودکار انجام‌شده‌ها"
                  description="انتقال خودکار کارهای تکمیل‌شده به بایگانی پس از مدت مشخص"
                  control={
                    <SegmentedControl<string>
                      value={String(generalPrefs.autoArchiveDays ?? 0)}
                      onChange={(v) =>
                        updateGeneralPrefs({
                          autoArchiveDays: Number(v) as 0 | 7 | 14 | 30,
                        })
                      }
                      options={[
                        { id: '0', label: 'خاموش' },
                        { id: '7', label: '۷ روز' },
                        { id: '14', label: '۱۴ روز' },
                        { id: '30', label: '۳۰ روز' },
                      ]}
                    />
                  }
                />
              </SectionCard>

              <SectionCard title="زمان و تقویم">
                <SettingRow
                  title="شروع هفته"
                  description="روز اول هفته در نمای تقویم و پیش‌رو"
                  control={
                    <SegmentedControl
                      value={generalPrefs.weekStart}
                      onChange={(weekStart) => updateGeneralPrefs({ weekStart })}
                      options={[
                        { id: 'sat', label: 'شنبه' },
                        { id: 'sun', label: 'یکشنبه' },
                        { id: 'mon', label: 'دوشنبه' },
                      ]}
                    />
                  }
                />
                <SettingRow
                  title="فرمت ساعت"
                  description="نحوه نمایش ساعت روی کارها و رویدادها"
                  control={
                    <SegmentedControl
                      value={generalPrefs.timeFormat}
                      onChange={(timeFormat) => updateGeneralPrefs({ timeFormat })}
                      options={[
                        { id: '24h', label: '۲۴ ساعته' },
                        { id: '12h', label: '۱۲ ساعته' },
                      ]}
                    />
                  }
                />
              </SectionCard>

              <SectionCard title="جریان کار روزانه">
                <SettingRow
                  title="هدف روزانه کارها"
                  description="تعداد کارهایی که برای تکمیل روز در نظر می‌گیری"
                  control={
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onDailyTaskGoalChange?.(Math.max(1, dailyTaskGoal - 1))}
                        className="flex size-7 items-center justify-center rounded-md border border-border/70 bg-background text-sm hover:bg-secondary cursor-pointer"
                      >
                        −
                      </button>
                      <span className="w-8 text-center text-[13px] font-semibold tabular-nums">
                        {toPersianDigits(dailyTaskGoal)}
                      </span>
                      <button
                        type="button"
                        onClick={() => onDailyTaskGoalChange?.(Math.min(20, dailyTaskGoal + 1))}
                        className="flex size-7 items-center justify-center rounded-md border border-border/70 bg-background text-sm hover:bg-secondary cursor-pointer"
                      >
                        +
                      </button>
                    </div>
                  }
                />
                <SettingRow
                  title="نمایش کارهای باقی‌مانده از دیروز"
                  description="یادآوری کارهای انجام‌نشده روزهای قبل در بالای صفحه امروز"
                  control={
                    <SettingsSwitch
                      checked={generalPrefs.autoRollover}
                      onChange={(autoRollover) => updateGeneralPrefs({ autoRollover })}
                      label="نمایش کارهای باقی‌مانده"
                    />
                  }
                />
              </SectionCard>

              <SectionCard title="آشنایی و داده‌های نمونه">
                <SettingRow
                  title="تور خوش‌آمدگویی جعبه"
                  description="اجرای دوبارهٔ مراحل انتخاب ظاهر، ریتم روز و شروع سریع"
                  control={
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => window.dispatchEvent(new Event('box:open-onboarding'))}
                    >
                      اجرای تور شروع
                    </Button>
                  }
                />
                {hasSample && (
                  <SettingRow
                    title="حذف داده‌های نمونه"
                    description="حذف یکجای کارها، یادداشت‌ها و پروژهٔ دارای برچسب «نمونه» بدون آسیب به داده‌های واقعی"
                    control={
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={clearingSample}
                        onClick={() => void handleClearSample()}
                        className="border-destructive/40 text-destructive hover:bg-destructive/10"
                      >
                        {clearingSample ? 'در حال حذف…' : 'حذف داده‌های نمونه'}
                      </Button>
                    }
                  />
                )}
              </SectionCard>
            </>
          )}

          {activeTab === 'appearance' && (
            <>
              <div>
                <h2 className="font-darvish text-[18px] font-semibold leading-7 text-foreground">ظاهر و تم</h2>
                <p className="mt-0.5 text-[12px] leading-5 text-muted-foreground">
                  ابتدا حالت سایدبار و سطح را انتخاب کن تا تم‌های هماهنگ نمایش داده شوند
                </p>
              </div>

              {/* 1. Surface Mode FIRST — drives which themes appear below */}
              <div className="space-y-2.5">
                <div className="px-0.5">
                  <h3 className="text-[11.5px] font-semibold uppercase tracking-wide text-muted-foreground">
                    حالت سایدبار و سطح
                  </h3>
                </div>
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                  <SurfacePreviewCard
                    mode="dark-sidebar"
                    label="سایدبار تیره"
                    sublabel="محتوا روشن"
                    active={appearance.surface === 'dark-sidebar'}
                    onClick={() => handleSurfaceSelect('dark-sidebar')}
                  />
                  <SurfacePreviewCard
                    mode="light-sidebar"
                    label="سایدبار روشن"
                    sublabel="محتوا تیره"
                    active={appearance.surface === 'light-sidebar'}
                    onClick={() => handleSurfaceSelect('light-sidebar')}
                  />
                  <SurfacePreviewCard
                    mode="dark"
                    label="تیره"
                    sublabel="تمام‌صفحه تیره"
                    active={appearance.surface === 'dark'}
                    onClick={() => handleSurfaceSelect('dark')}
                  />
                  <SurfacePreviewCard
                    mode="light"
                    label="روشن"
                    sublabel="تمام‌صفحه روشن"
                    active={appearance.surface === 'light'}
                    onClick={() => handleSurfaceSelect('light')}
                  />
                </div>
              </div>

              {/* 2. Theme visual thumbnail cards filtered by active surface polarity */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between px-0.5">
                  <h3 className="text-[11.5px] font-semibold uppercase tracking-wide text-muted-foreground">
                    تم ({mainIsDark ? 'تیره' : 'روشن'})
                  </h3>
                </div>
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
                  {relevantThemes.map((t) => {
                    const active = currentTheme === t.id;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        onClick={() => onThemeChange?.(t.id)}
                        className="group flex flex-col items-center gap-1.5 text-center cursor-pointer outline-none"
                      >
                        <div
                          className={cn(
                            'relative flex h-[60px] w-full overflow-hidden rounded-xl border-2 transition-all',
                            active
                              ? 'border-primary shadow-sm ring-2 ring-primary/20'
                              : 'border-border/70 hover:border-foreground/30'
                          )}
                          style={{ backgroundColor: t.previewColors.bg }}
                        >
                          {/* Mini sidebar */}
                          <div
                            className="flex w-[28%] shrink-0 flex-col gap-1.5 border-e p-1.5"
                            style={{
                              borderColor: t.previewColors.border,
                              backgroundColor: t.previewColors.card,
                            }}
                          >
                            <span
                              className="size-2 rounded-full"
                              style={{ backgroundColor: t.previewColors.accent }}
                            />
                            <span
                              className="h-1 w-full rounded-full opacity-35"
                              style={{ backgroundColor: t.previewColors.text }}
                            />
                            <span
                              className="h-1 w-3/4 rounded-full opacity-20"
                              style={{ backgroundColor: t.previewColors.text }}
                            />
                          </div>

                          {/* Mini main canvas */}
                          <div className="flex flex-1 flex-col justify-center gap-1.5 p-2">
                            <span
                              className="h-1.5 w-3/5 rounded-full opacity-80"
                              style={{ backgroundColor: t.previewColors.text }}
                            />
                            <span
                              className="h-1 w-4/5 rounded-full opacity-25"
                              style={{ backgroundColor: t.previewColors.text }}
                            />
                            <div className="mt-0.5 flex items-center gap-1">
                              <span
                                className="size-1.5 rounded-full"
                                style={{ backgroundColor: t.previewColors.accent }}
                              />
                              <span
                                className="h-1.5 flex-1 rounded-full opacity-35"
                                style={{ backgroundColor: t.previewColors.accent }}
                              />
                            </div>
                          </div>

                          {active && (
                            <span className="absolute left-1.5 top-1.5 flex size-4 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-xs">
                              <RiCheckLine className="size-2.5" />
                            </span>
                          )}
                        </div>
                        <span
                          className={cn(
                            'truncate text-[11.5px]',
                            active ? 'font-semibold text-foreground' : 'font-medium text-muted-foreground group-hover:text-foreground'
                          )}
                        >
                          {t.name}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 3. Primary Color circular swatches */}
              <div className="space-y-2 rounded-2xl border border-border/60 bg-card/65 px-4 py-3.5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-[12.5px] font-semibold text-foreground">رنگ اصلی</h3>
                    <p className="mt-0.5 text-[11px] text-muted-foreground">
                      رنگ تاکیدی دکمه‌ها، انتخاب‌ها و هایلایت در کل برنامه
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {PRIMARY_COLORS.map((color) => {
                      const active = appearance.primaryColor === color.id;
                      const swatchBg =
                        color.id === 'default'
                          ? THEMES.find((t) => t.id === currentTheme)?.previewColors.accent || '#528ff5'
                          : color.hex;
                      return (
                        <button
                          key={color.id}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          title={color.label}
                          aria-label={color.label}
                          onClick={() => updateAppearance({ primaryColor: color.id })}
                          className={cn(
                            'relative flex size-6 items-center justify-center rounded-full transition-transform cursor-pointer hover:scale-110',
                            active && 'ring-2 ring-foreground ring-offset-2 ring-offset-card'
                          )}
                          style={{ backgroundColor: swatchBg }}
                        >
                          {color.id === 'default' && (
                            <span className="size-2 rounded-full bg-white/85 shadow-2xs" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* 4. Text Size & Font visual cards */}
              <div className="space-y-4">
                <div className="space-y-2">
                  <h3 className="px-0.5 text-[11.5px] font-semibold uppercase tracking-wide text-muted-foreground">
                    اندازه متن
                  </h3>
                  <div className="grid grid-cols-3 gap-2">
                    {(
                      [
                        { id: 'sm' as TextScale, label: 'کوچک', sizeClass: 'text-[15px]' },
                        { id: 'md' as TextScale, label: 'متوسط', sizeClass: 'text-[18px]' },
                        { id: 'lg' as TextScale, label: 'بزرگ', sizeClass: 'text-[21px]' },
                      ] as const
                    ).map((opt) => {
                      const active = appearance.textScale === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          onClick={() => updateAppearance({ textScale: opt.id })}
                          className={cn(
                            'flex h-[66px] flex-col items-center justify-center gap-1 rounded-xl border transition-all cursor-pointer',
                            active
                              ? 'border-primary bg-primary/8 text-foreground'
                              : 'border-border/60 bg-card/60 text-muted-foreground hover:border-border hover:text-foreground'
                          )}
                        >
                          <span className={cn('font-semibold leading-none text-foreground', opt.sizeClass)}>
                            اب
                          </span>
                          <span className="text-[11px] font-medium">{opt.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-2">
                  <h3 className="px-0.5 text-[11.5px] font-semibold uppercase tracking-wide text-muted-foreground">
                    فونت یادداشت و برنامه
                  </h3>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {(
                      [
                        { id: 'estedad' as FontChoice, label: 'استعداد', style: { fontFamily: "'Estedad', 'Dana', sans-serif" } },
                        { id: 'dana' as FontChoice, label: 'دانا', style: { fontFamily: "'Dana', sans-serif" } },
                        { id: 'pishkhan' as FontChoice, label: 'پیشخوان', style: { fontFamily: "'Vazirmatn', 'Segoe UI', Tahoma, sans-serif" } },
                        { id: 'system' as FontChoice, label: 'سیستم', style: { fontFamily: 'system-ui, Tahoma, sans-serif' } },
                      ] as const
                    ).map((opt) => {
                      const active = appearance.font === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          onClick={() => updateAppearance({ font: opt.id })}
                          className={cn(
                            'flex h-[66px] flex-col items-center justify-center gap-1 rounded-xl border transition-all cursor-pointer',
                            active
                              ? 'border-primary bg-primary/8 text-foreground'
                              : 'border-border/60 bg-card/60 text-muted-foreground hover:border-border hover:text-foreground'
                          )}
                        >
                          <span
                            className="text-[18px] font-semibold leading-none text-foreground"
                            style={opt.style}
                          >
                            اب
                          </span>
                          <span className="text-[11px] font-medium">{opt.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              <SectionCard>
                <SettingRow
                  title="نمایش تیترها با فونت متفاوت"
                  description="عناوین صفحات و بخش‌ها با قلم نمایشی متمایز نشان داده شوند"
                  control={
                    <Switch
                      checked={appearance.displayHeadingFont}
                      onChange={(displayHeadingFont) => updateAppearance({ displayHeadingFont })}
                      label="نمایش تیترها با فونت متفاوت"
                    />
                  }
                />
                <SettingRow
                  title="عمق و انیمیشن (سبک جاذبه)"
                  description="نور ظریف لبه بالایی، خطوط دقیق و انیمیشن نرم منوها"
                  control={
                    <SegmentedControl<DepthLevel>
                      value={appearance.depth}
                      onChange={(depth) => updateAppearance({ depth })}
                      options={[
                        { id: 'off', label: 'خاموش' },
                        { id: 'low', label: 'کم' },
                        { id: 'medium', label: 'متوسط' },
                        { id: 'high', label: 'زیاد' },
                      ]}
                    />
                  }
                />
              </SectionCard>
            </>
          )}

          {activeTab === 'sidebar' && (
            <>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="font-darvish text-[18px] font-semibold leading-7 text-foreground">شخصی‌سازی سایدبار</h2>
                  <p className="mt-0.5 text-[12px] leading-5 text-muted-foreground">
                    مشخص کن کدام بخش‌ها و با چه ترتیبی در سایدبار نمایش داده شوند
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSidebarConfig(DEFAULT_SIDEBAR_CONFIG)}
                  className="inline-flex items-center gap-1 rounded-lg border border-border/70 px-2.5 py-1 text-[11px] font-medium text-muted-foreground hover:bg-secondary hover:text-foreground cursor-pointer"
                >
                  <RiRefreshLine className="size-3.5" />
                  <span>پیش‌فرض</span>
                </button>
              </div>

              <SectionCard title="آیتم‌های ناوبری اصلی">
                {navItemsMeta.map((item) => (
                  <SettingRow
                    key={item.id}
                    title={item.label}
                    description={item.desc}
                    control={
                      <SettingsSwitch
                        checked={sidebarConfig.visibleNav[item.id]}
                        onChange={(v) => toggleNav(item.id, v)}
                        label={item.label}
                      />
                    }
                  />
                ))}
              </SectionCard>

              <SectionCard
                title="بخش‌های پایینی و ترتیب نمایش"
                description="می‌توانی بخش‌ها را مخفی کنی یا ترتیب قرارگیری‌شان را تغییر دهی"
              >
                {sidebarConfig.sections.map((sec, idx) => {
                  const meta = sectionLabels[sec.id];
                  return (
                    <SettingRow
                      key={sec.id}
                      title={meta.title}
                      description={meta.desc}
                      control={
                        <div className="flex items-center gap-2">
                          <div className="flex items-center gap-0.5">
                            <button
                              type="button"
                              disabled={idx === 0}
                              onClick={() => moveSection(idx, -1)}
                              aria-label="انتقال به بالا"
                              className="flex size-6 items-center justify-center rounded-md text-muted-foreground hover:bg-secondary hover:text-foreground disabled:opacity-30 cursor-pointer"
                            >
                              <RiArrowUpSLine className="size-4" />
                            </button>
                            <button
                              type="button"
                              disabled={idx === sidebarConfig.sections.length - 1}
                              onClick={() => moveSection(idx, 1)}
                              aria-label="انتقال به پایین"
                              className="flex size-6 items-center justify-center rounded-md text-muted-foreground hover:bg-secondary hover:text-foreground disabled:opacity-30 cursor-pointer"
                            >
                              <RiArrowDownSLine className="size-4" />
                            </button>
                          </div>
                          <SettingsSwitch
                            checked={sec.visible}
                            onChange={(v) => toggleSection(sec.id, v)}
                            label={meta.title}
                          />
                        </div>
                      }
                    />
                  );
                })}
              </SectionCard>
            </>
          )}

          {activeTab === 'notifications' && (
            <>
              <div>
                <h2 className="font-darvish text-[18px] font-semibold leading-7 text-foreground">اعلان‌ها و بازخورد</h2>
                <p className="mt-0.5 text-[12px] leading-5 text-muted-foreground">
                  تنظیم یادآوری کارها، خلاصه روزانه و بازخورد صوتی
                </p>
              </div>
              <SectionCard>
                <SettingRow
                  title="اعلان‌های سیستم"
                  description="نمایش اعلان مرورگر یا دسکتاپ هنگام رسیدن موعد یادآور"
                  control={
                    <SettingsSwitch
                      checked={generalPrefs.browserNotifications}
                      onChange={async (enabled) => {
                        if (enabled && typeof Notification !== 'undefined' && Notification.permission === 'default') {
                          await Notification.requestPermission().catch(() => {});
                        }
                        updateGeneralPrefs({ browserNotifications: enabled });
                      }}
                      label="اعلان‌های سیستم"
                    />
                  }
                />
                <SettingRow
                  title="صدای تکمیل کار"
                  description="پخش افکت صوتی ملایم هنگام تیک زدن کارها"
                  control={
                    <SettingsSwitch
                      checked={generalPrefs.completionSound}
                      onChange={(completionSound) => updateGeneralPrefs({ completionSound })}
                      label="صدای تکمیل کار"
                    />
                  }
                />
                <SettingRow
                  title="خلاصه صبحگاهی"
                  description="نمایش بنر خلاصه کارها و رویدادهای امروز در بالای صفحه"
                  control={
                    <SettingsSwitch
                      checked={generalPrefs.morningSummary}
                      onChange={(morningSummary) => updateGeneralPrefs({ morningSummary })}
                      label="خلاصه صبحگاهی"
                    />
                  }
                />
              </SectionCard>
            </>
          )}

          {activeTab === 'ai' && (
            <>
              <div>
                <h2 className="font-darvish text-[18px] font-semibold leading-7 text-foreground">دستیار هوش مصنوعی</h2>
                <p className="mt-0.5 text-[12px] leading-5 text-muted-foreground">
                  پیکربندی مدل و کلید دسترسی دستیار هوشمند
                </p>
              </div>
              <AssistantSettings />
            </>
          )}

          {activeTab === 'account' && (
            <>
              <div>
                <h2 className="font-darvish text-[18px] font-semibold leading-7 text-foreground">حساب و همگام‌سازی</h2>
                <p className="mt-0.5 text-[12px] leading-5 text-muted-foreground">
                  وضعیت اتصال ابری و مدیریت نشست کاربری
                </p>
              </div>
              <SectionCard>
                {user ? (
                  <>
                    <SettingRow
                      title={user.email || 'کاربر وارد شده'}
                      description="داده‌ها به‌صورت محلی ذخیره و با حساب ابری همگام می‌شوند"
                      control={
                        <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                          متصل
                        </span>
                      }
                    />
                    <SettingRow
                      title="همگام‌سازی دستی"
                      description="به‌روزرسانی فوری داده‌ها با سرور ابری"
                      control={
                        <Button
                          variant="outline"
                          disabled={syncingNow}
                          onClick={() => void handleManualSync()}
                        >
                          <RiRefreshLine className={cn('size-3.5', syncingNow && 'animate-spin')} />
                          <span>همگام‌سازی</span>
                        </Button>
                      }
                    />
                    <div className="p-3.5">
                      <Button variant="danger" onClick={() => void signOut()}>
                        <RiLogoutBoxRLine className="size-3.5" />
                        <span>خروج از حساب</span>
                      </Button>
                    </div>
                  </>
                ) : (
                  <SettingRow
                    title="حالت محلی (بدون حساب)"
                    description="برای همگام‌سازی بین دستگاه‌ها وارد حساب خود شوید"
                    control={
                      <Button variant="primary" onClick={() => onOpenAuthModal?.()}>
                        <RiLoginBoxLine className="size-3.5" />
                        <span>ورود به حساب</span>
                      </Button>
                    }
                  />
                )}
              </SectionCard>
            </>
          )}

          {activeTab === 'backup' && (
            <>
              <div>
                <h2 className="font-darvish text-[18px] font-semibold leading-7 text-foreground">پشتیبان‌گیری و بازیابی</h2>
                <p className="mt-0.5 text-[12px] leading-5 text-muted-foreground">
                  خروجی کامل از یادداشت‌ها، کارها، باکس‌ها و برچسب‌ها در قالب JSON
                </p>
              </div>
              <SectionCard>
                <SettingRow
                  title="خروجی فایل پشتیبان (Export)"
                  description="ذخیره یک نسخه کامل از تمام اطلاعات فعلی روی دستگاه"
                  control={
                    <button
                      type="button"
                      disabled={busyBackup}
                      onClick={() => void handleExport()}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-secondary px-3 py-1.5 text-[12px] font-medium text-foreground hover:bg-secondary/80 disabled:opacity-50 cursor-pointer"
                    >
                      <RiDownload2Line className="size-4" />
                      <span>دانلود JSON</span>
                    </button>
                  }
                />
                <SettingRow
                  title="بازیابی از فایل پشتیبان (Import)"
                  description="افزودن اطلاعات از یک فایل JSON قبلی"
                  control={
                    <>
                      <input
                        ref={backupInputRef}
                        type="file"
                        accept="application/json"
                        onChange={(e) => void handleImport(e)}
                        className="hidden"
                      />
                      <Button
                        variant="outline"
                        disabled={busyBackup}
                        onClick={() => backupInputRef.current?.click()}
                      >
                        <RiUpload2Line className="size-3.5" />
                        <span>انتخاب فایل</span>
                      </Button>
                    </>
                  }
                />
              </SectionCard>
            </>
          )}

          {activeTab === 'shortcuts' && (
            <>
              <div>
                <h2 className="font-darvish text-[18px] font-semibold leading-7 text-foreground">میانبرهای صفحه‌کلید</h2>
                <p className="mt-0.5 text-[12px] leading-5 text-muted-foreground">
                  دسترسی سریع به بخش‌های کلیدی بدون استفاده از ماوس
                </p>
              </div>
              <SectionCard>
                {[
                  { label: 'جستجو و فرمان سریع (Command Bar)', keys: shortcutLabel('K') },
                  { label: 'جستجوی همه‌کاره', keys: shortcutLabel('P') },
                  { label: 'باز کردن منوی ساخت جدید', keys: 'N' },
                  { label: 'ساخت کار جدید', keys: 'T' },
                  { label: 'باز و بسته کردن سایدبار', keys: shortcutLabel('B') },
                  { label: 'بستن پنجره یا پنل باز', keys: 'Esc' },
                ].map((row) => (
                  <div
                    key={row.label}
                    className="flex items-center justify-between px-3.5 py-2.5 text-[12.5px]"
                  >
                    <span className="text-foreground">{row.label}</span>
                    <kbd className="rounded-md border border-border/80 bg-muted/60 px-2 py-0.5 font-mono text-[11px] text-muted-foreground">
                      {row.keys}
                    </kbd>
                  </div>
                ))}
              </SectionCard>
            </>
          )}

          {activeTab === 'about' && (
            <>
              <div>
                <h2 className="font-darvish text-[18px] font-semibold leading-7 text-foreground">درباره جعبه</h2>
                <p className="mt-0.5 text-[12px] leading-5 text-muted-foreground">
                  فضای کار یکپارچه فارسی برای یادداشت‌ها، کارها، باکس‌ها و تقویم
                </p>
              </div>
              <SectionCard title="نسخه و تغییرات اخیر">
                <div className="space-y-2 px-3.5 py-3 text-[12px] leading-relaxed text-muted-foreground">
                  <p>• بازطراحی تجربه یادداشت‌ها با پنل Side-Peek، نمای تمام‌صفحه و کاور/پس‌زمینه دوگانه</p>
                  <p>• تنظیمات ۲ ستونه جدید، ۴ حالت سطح مستقل (سایدبار/محتوا)، تم‌های رنگی کامل و عمق جاذبه</p>
                  <p>• باکس‌های یکپارچه (پوشه + ویوهای کارت/لیست/جدول/برد + زیرباکس + بلوک زنده `/view`)</p>
                  <p>• نوار پروپرتی `+` یکپارچه، افزودن سریع کار و صفحه چندروزه «پیش‌رو (Upcoming)»</p>
                </div>
              </SectionCard>

              <SectionCard title="حالت دمو">
                <SettingRow
                  title={demoActive ? 'حالت دمو روشن است' : 'داده‌های نمونه برای عکس و ویدیو'}
                  description={
                    demoActive
                      ? 'فضای نمونه یک ماه و یک سال کار، یادداشت، رویداد و آمار دارد. با خروج از حالت دمو، داده‌های واقعی خودتان برمی‌گردد.'
                      : 'یک فضای نمونه پر از کار، یادداشت، رویداد و آمار برای ضبط عکس و ویدیوی شبکه‌های اجتماعی. داده‌های واقعی شما دست نمی‌خورد.'
                  }
                  control={
                    <button
                      type="button"
                      disabled={busyDemo}
                      onClick={() => (demoActive ? handleExitDemo() : void handleEnterDemo())}
                      className={cn(
                        'inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-medium transition-colors disabled:opacity-50 cursor-pointer',
                        demoActive
                          ? 'border-rose-500/40 bg-rose-500/10 text-rose-600 hover:bg-rose-500/15 dark:text-rose-400'
                          : 'border-border/70 text-muted-foreground hover:bg-secondary hover:text-foreground'
                      )}
                    >
                      {busyDemo ? (
                        <RiRefreshLine className="size-3.5 animate-spin" />
                      ) : demoActive ? (
                        <RiLogoutBoxRLine className="size-3.5" />
                      ) : (
                        <RiPlayCircleLine className="size-3.5" />
                      )}
                      <span>{demoActive ? 'خروج از حالت دمو' : 'حالت دمو'}</span>
                    </button>
                  }
                />
              </SectionCard>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
