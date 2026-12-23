import React, { useEffect, useState } from 'react';
import {
  RiAddLine,
  RiArrowDownSLine,
  RiArrowLeftLine,
  RiArrowRightLine,
  RiCalendar2Line,
  RiCheckLine,
  RiCloseLine,
  RiDeleteBinLine,
  RiFireLine,
  RiLayoutGridLine,
  RiRepeatLine,
  RiShieldCheckLine,
  RiSparklingLine,
} from '@remixicon/react';
import { toPersianDigits, getTodayJalaliKey } from '@/lib/jalali';
import { DARK_THEMES, LIGHT_THEMES, isDarkMode, type ThemeId } from '@/lib/theme';
import {
  PRIMARY_COLORS,
  useAppearance,
  useGeneralPrefs,
  useSidebarConfig,
  type FontChoice,
  type SidebarNavId,
  type SurfaceMode,
  type TextScale,
} from '@/lib/appearance';
import { seedSampleWorkspace } from '@/lib/seed';
import { taskRepo, noteRepo } from '@/repositories';
import { cn } from '@/lib/utils';

export const ONBOARDING_DONE_KEY = 'box:onboarding-done';

interface OnboardingDialogProps {
  open: boolean;
  dailyGoal: number;
  onDailyGoalChange: (goal: number) => void;
  theme: ThemeId;
  onThemeChange: (theme: ThemeId) => void;
  onClose: () => void;
}

interface StarterSuggestion {
  id: string;
  title: string;
  isHabit?: boolean;
  recurrenceRule?: string;
  checked: boolean;
  isCustom?: boolean;
}

const STEP_COUNT = 4;
const GOAL_CHOICES = [3, 5, 7, 10];

const SURFACE_OPTIONS: Array<{ id: SurfaceMode; label: string }> = [
  { id: 'dark-sidebar', label: 'سایدبار تیره' },
  { id: 'light-sidebar', label: 'سایدبار روشن' },
  { id: 'dark', label: 'تیره کامل' },
  { id: 'light', label: 'روشن کامل' },
];

const TEXT_SIZE_OPTIONS: Array<{ id: TextScale; label: string; sampleClass: string }> = [
  { id: 'sm', label: 'کوچک', sampleClass: 'text-[14px]' },
  { id: 'md', label: 'متوسط', sampleClass: 'text-[16px]' },
  { id: 'lg', label: 'بزرگ', sampleClass: 'text-[18px]' },
];

const FONT_OPTIONS: Array<{ id: FontChoice; label: string; fontFamily: string }> = [
  { id: 'estedad', label: 'استعداد', fontFamily: "'Estedad', sans-serif" },
  { id: 'dana', label: 'دانا', fontFamily: "'Dana', sans-serif" },
  { id: 'pishkhan', label: 'پیشخوان', fontFamily: "'Vazirmatn', sans-serif" },
  { id: 'system', label: 'سیستم', fontFamily: 'system-ui, sans-serif' },
];

const SIDEBAR_MODULES: Array<{ id: SidebarNavId; label: string }> = [
  { id: 'tasks', label: 'امروز و کارها' },
  { id: 'upcoming', label: 'پیش‌رو' },
  { id: 'habits', label: 'عادت‌ها' },
  { id: 'calendar', label: 'تقویم' },
  { id: 'notes', label: 'یادداشت‌ها' },
  { id: 'boxes', label: 'باکس‌ها' },
  { id: 'tags', label: 'برچسب‌ها' },
  { id: 'views', label: 'نماها' },
  { id: 'collections', label: 'مجموعه‌ها' },
  { id: 'saved', label: 'ذخیره‌شده‌ها' },
  { id: 'focus', label: 'تمرکز' },
];

const START_HOURS = [6, 7, 8, 9, 10, 11];
const END_HOURS = [18, 19, 20, 21, 22, 23, 24];

const DEFAULT_SUGGESTIONS: StarterSuggestion[] = [
  {
    id: 'walk',
    title: 'پیاده‌روی ۲۰ دقیقه‌ای',
    isHabit: true,
    recurrenceRule: 'daily',
    checked: true,
  },
  {
    id: 'inbox-zero',
    title: 'مرور پیام‌ها و ایمیل‌های مهم',
    checked: true,
  },
  {
    id: 'water',
    title: 'نوشیدن ۸ لیوان آب',
    isHabit: true,
    recurrenceRule: 'daily',
    checked: true,
  },
  {
    id: 'plan-tomorrow',
    title: 'نوشتن ۳ اولویت اصلی فردا',
    checked: false,
  },
];

const PILLARS = [
  {
    icon: RiShieldCheckLine,
    title: 'آفلاین و خصوصی',
    body: 'داده‌هایت روی همین دستگاه می‌ماند؛ سریع و بدون وابستگی به اینترنت.',
  },
  {
    icon: RiCalendar2Line,
    title: 'تقویم و برنامهٔ روزانهٔ شمسی',
    body: 'امروز، نمای ساعتی برنامه، تقویم و عادت‌ها همه با تقویم شمسی هماهنگ‌اند.',
  },
  {
    icon: RiLayoutGridLine,
    title: 'یکپارچه و قابل شخصی‌سازی',
    body: 'کار، یادداشت، رویداد و عادت در یک فضای آرام با ظاهر دلخواه تو.',
  },
];

const formatHourFa = (hour: number) => `${toPersianDigits(String(hour).padStart(2, '0'))}:۰۰`;

/**
 * Animated mini workspace illustration for Step 1.
 */
const WelcomeHeroPreview: React.FC = () => (
  <div className="relative mt-4 overflow-hidden rounded-2xl border border-border/70 bg-gradient-to-br from-secondary/45 via-card to-secondary/20 p-3.5">
    <div className="flex gap-2.5">
      {/* Mini RTL Sidebar */}
      <div className="hidden w-24 shrink-0 flex-col gap-1.5 rounded-xl border border-border/60 bg-card/80 p-2 sm:flex">
        <div className="flex items-center gap-1.5">
          <span className="size-2 rounded-full bg-primary" />
          <span className="h-2 w-12 rounded-full bg-foreground/75" />
        </div>
        <div className="h-1.5 w-14 rounded-full bg-foreground/20" />
        <div className="h-1.5 w-10 rounded-full bg-foreground/20" />
        <div className="h-1.5 w-12 rounded-full bg-foreground/20" />
        <div className="mt-auto flex items-center gap-1">
          <span className="size-2 rounded-full bg-orange-500/80" />
          <span className="h-1.5 w-9 rounded-full bg-foreground/25" />
        </div>
      </div>

      {/* Mini Today & Timeline Cards */}
      <div className="flex flex-1 flex-col gap-2">
        <div className="flex items-center justify-between rounded-xl border border-border/60 bg-card/90 px-3 py-2 shadow-2xs">
          <div className="flex items-center gap-2">
            <span className="flex size-4 items-center justify-center rounded-full bg-primary text-primary-foreground">
              <RiCheckLine className="size-2.5" />
            </span>
            <span className="text-[11px] font-medium text-foreground">
              مرور برنامهٔ صبحگاهی
            </span>
          </div>
          <span className="rounded-md bg-orange-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-orange-500 tabular-nums">
            🔥 ۵
          </span>
        </div>

        <div className="relative flex items-center justify-between rounded-xl border border-primary/35 bg-primary/8 px-3 py-2">
          <div className="flex items-center gap-2">
            <span className="size-2 animate-pulse rounded-full bg-rose-500" />
            <span className="text-[11px] font-medium text-foreground">
              جلسه طراحی محصول
            </span>
          </div>
          <span className="rounded-md bg-rose-500/15 px-1.5 py-0.5 text-[9.5px] font-semibold text-rose-500">
            الان
          </span>
        </div>

        <div className="flex items-center justify-between rounded-xl border border-border/50 bg-card/70 px-3 py-1.5">
          <span className="text-[10.5px] text-muted-foreground">
            📝 یادداشت: ایده‌های نسخهٔ جدید
          </span>
          <span className="h-1.5 w-8 rounded-full bg-foreground/15" />
        </div>
      </div>
    </div>
  </div>
);

/**
 * Four-step interactive onboarding tour inspired by Woday:
 * 1. Calm welcome + animated workspace preview
 * 2. Live appearance picker ("Make it yours") — changes apply behind the card
 * 3. Sidebar modules + Daily rhythm (Goal, Week start, Aligned start/end hours)
 * 4. Checkable suggested tasks/habits + custom task entry + optional sample workspace
 */
export const OnboardingDialog: React.FC<OnboardingDialogProps> = ({
  open,
  dailyGoal,
  onDailyGoalChange,
  theme,
  onThemeChange,
  onClose,
}) => {
  const [step, setStep] = useState(0);
  const [appearance, updateAppearance] = useAppearance();
  const [generalPrefs, updateGeneralPrefs] = useGeneralPrefs();
  const [sidebarConfig, setSidebarConfig] = useSidebarConfig();
  const [includeSample, setIncludeSample] = useState(true);
  const [suggestions, setSuggestions] = useState<StarterSuggestion[]>(DEFAULT_SUGGESTIONS);
  const [draft, setDraft] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) {
      setStep(0);
      setDraft('');
      setSuggestions(DEFAULT_SUGGESTIONS);
      setSaving(false);
      return;
    }
    let cancelled = false;
    void Promise.all([taskRepo.list(), noteRepo.list()])
      .then(([tasks, notes]) => {
        if (!cancelled) {
          setIncludeSample(tasks.length === 0 && notes.length === 0);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const isLast = step === STEP_COUNT - 1;
  const mainIsDark = appearance.surface === 'dark' || appearance.surface === 'light-sidebar';
  const sidebarIsDark = appearance.surface === 'dark' || appearance.surface === 'dark-sidebar';
  const relevantThemes = mainIsDark ? DARK_THEMES : LIGHT_THEMES;

  const handleSurfaceSelect = (mode: SurfaceMode) => {
    updateAppearance({ surface: mode });
    const targetDark = mode === 'dark' || mode === 'light-sidebar';
    if (isDarkMode(theme) !== targetDark) {
      onThemeChange(targetDark ? 'gravity-dark' : 'claude-light');
    }
  };

  const toggleSidebarItem = (id: SidebarNavId) => {
    if (id === 'tasks') return; // Keep Today/Tasks always enabled
    setSidebarConfig({
      ...sidebarConfig,
      visibleNav: {
        ...sidebarConfig.visibleNav,
        [id]: !sidebarConfig.visibleNav[id],
      },
    });
  };

  const toggleSuggestion = (id: string) => {
    setSuggestions((prev) =>
      prev.map((item) => (item.id === id ? { ...item, checked: !item.checked } : item))
    );
  };

  const removeCustomSuggestion = (id: string) => {
    setSuggestions((prev) => prev.filter((item) => item.id !== id));
  };

  const addCustomDraft = () => {
    const title = draft.trim();
    if (!title) return;
    if (suggestions.some((s) => s.title.toLowerCase() === title.toLowerCase())) {
      setDraft('');
      return;
    }
    setSuggestions((prev) => [
      ...prev,
      {
        id: `custom-${Date.now()}`,
        title,
        checked: true,
        isCustom: true,
      },
    ]);
    setDraft('');
  };

  const handleFinish = async () => {
    if (saving) return;
    setSaving(true);
    try {
      if (includeSample) {
        await seedSampleWorkspace();
      }

      const pendingTitle = draft.trim();
      const selectedTasks: StarterSuggestion[] = [
        ...suggestions.filter((s) => s.checked),
        ...(pendingTitle
          ? [{ id: 'pending', title: pendingTitle, checked: true }]
          : []),
      ];

      if (selectedTasks.length > 0) {
        const dueDate = getTodayJalaliKey();
        for (let index = 0; index < selectedTasks.length; index += 1) {
          const item = selectedTasks[index];
          await taskRepo.create({
            entry_id: null,
            title: item.title,
            status: 'open',
            time_of_day: 'anytime',
            due_date: dueDate,
            recurrence_rule: item.isHabit ? item.recurrenceRule || 'daily' : undefined,
            recurrence_start_date: item.isHabit ? dueDate : undefined,
            done_dates: item.isHabit ? [] : undefined,
            tag_ids: [],
            subtasks: [],
            order: index,
          });
        }
        try {
          window.dispatchEvent(new Event('task-updated'));
          window.dispatchEvent(new Event('box:data-changed'));
        } catch {}
      }
    } catch (err) {
      console.error('Onboarding finish failed:', err);
    } finally {
      setSaving(false);
    }
    onClose();
  };

  const goNext = () => {
    if (isLast) void handleFinish();
    else setStep((current) => Math.min(STEP_COUNT - 1, current + 1));
  };

  return (
    <div
      dir="rtl"
      role="dialog"
      aria-modal="true"
      aria-label="آشنایی با جعبه"
      className="fixed inset-0 z-[260] flex items-end justify-center bg-black/35 p-3 backdrop-blur-[2px] sm:items-center sm:p-5"
    >
      <div
        className={cn(
          'flex max-h-[90vh] w-full flex-col overflow-hidden rounded-[22px] border border-border/75 bg-card shadow-2xl transition-all duration-300',
          step === 1 || step === 2 ? 'max-w-[650px]' : 'max-w-[540px]'
        )}
      >
        {/* Header with animated step pills */}
        <div className="flex shrink-0 items-center justify-between px-5 pt-4">
          <div className="flex items-center gap-2.5">
            <div className="flex items-center gap-1.5">
              {Array.from({ length: STEP_COUNT }).map((_, index) => (
                <button
                  key={index}
                  type="button"
                  onClick={() => setStep(index)}
                  aria-label={`مرحله ${toPersianDigits(index + 1)}`}
                  className={cn(
                    'h-1.5 rounded-full transition-all duration-300 cursor-pointer',
                    index === step
                      ? 'w-7 bg-primary'
                      : index < step
                        ? 'w-2.5 bg-primary/45'
                        : 'w-2 bg-foreground/15 hover:bg-foreground/30'
                  )}
                />
              ))}
            </div>
            <span className="text-[11px] tabular-nums text-muted-foreground">
              مرحله {toPersianDigits(step + 1)} از {toPersianDigits(STEP_COUNT)}
            </span>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="بستن"
            className="flex items-center gap-1 rounded-lg px-2 py-1 text-[11.5px] text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground cursor-pointer"
          >
            <span>رد شدن</span>
            <RiCloseLine className="size-3.5" />
          </button>
        </div>

        {/* Scrollable animated body */}
        <div
          key={step}
          className="min-h-0 flex-1 overflow-y-auto px-5 pb-3 pt-4 sm:px-6 animate-in fade-in slide-in-from-bottom-2 duration-200"
        >
          {/* STEP 1: Calm Welcome + Visual Workspace Preview */}
          {step === 0 && (
            <div>
              <div className="flex items-center gap-3">
                <img
                  src="/Boxs/Box 2.png"
                  alt="جعبه"
                  className="size-12 rounded-2xl object-contain transition-transform duration-300 hover:scale-105"
                />
                <div>
                  <h2 className="font-darvish text-[23px] font-semibold leading-8 text-foreground">
                    به جعبه خوش آمدی
                  </h2>
                  <p className="text-[12px] text-muted-foreground">
                    ذهن دوم فارسی، آفلاین و خصوصی برای نظم روزانه
                  </p>
                </div>
              </div>

              <WelcomeHeroPreview />

              <div className="mt-3.5 grid gap-2">
                {PILLARS.map((pillar) => {
                  const Icon = pillar.icon;
                  return (
                    <div
                      key={pillar.title}
                      className="flex items-start gap-3 rounded-2xl border border-border/60 bg-secondary/20 p-3 transition-colors hover:bg-secondary/35"
                    >
                      <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                        <Icon className="size-4" />
                      </span>
                      <div className="min-w-0">
                        <div className="text-[12.5px] font-semibold text-foreground">
                          {pillar.title}
                        </div>
                        <p className="mt-0.5 text-[11px] leading-5 text-muted-foreground">
                          {pillar.body}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* STEP 2: Make it yours (Live Appearance) */}
          {step === 1 && (
            <div className="space-y-4">
              <div>
                <h2 className="font-darvish text-[22px] font-semibold leading-8 text-foreground">
                  ظاهر دلخواهت را بساز
                </h2>
                <p className="mt-0.5 text-[12px] leading-5 text-muted-foreground">
                  هر تغییری که انتخاب کنی همان لحظه پشت همین پنجره اعمال می‌شود.
                </p>
              </div>

              {/* Surface mode */}
              <div>
                <div className="mb-1.5 text-[11px] font-semibold text-muted-foreground">
                  حالت سطح و سایدبار
                </div>
                <div
                  role="radiogroup"
                  aria-label="حالت سطح"
                  className="grid grid-cols-2 gap-1.5 sm:grid-cols-4"
                >
                  {SURFACE_OPTIONS.map((opt) => {
                    const active = appearance.surface === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        onClick={() => handleSurfaceSelect(opt.id)}
                        className={cn(
                          'rounded-xl border px-2.5 py-2 text-[11.5px] font-medium transition-all cursor-pointer',
                          active
                            ? 'border-primary bg-primary/10 text-foreground'
                            : 'border-border/65 bg-secondary/20 text-muted-foreground hover:bg-secondary/50 hover:text-foreground'
                        )}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Themes grid (Woday-style mini windows) */}
              <div>
                <div className="mb-1.5 text-[11px] font-semibold text-muted-foreground">
                  پالت رنگی ({mainIsDark ? 'تیره' : 'روشن'})
                </div>
                <div
                  role="radiogroup"
                  aria-label="پالت رنگی"
                  className="grid grid-cols-2 gap-2 sm:grid-cols-5"
                >
                  {relevantThemes.map((t) => {
                    const selected = theme === t.id;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        onClick={() => onThemeChange(t.id)}
                        className="group flex flex-col items-center gap-1.5 rounded-xl p-1 text-center transition-transform hover:-translate-y-0.5 cursor-pointer"
                      >
                        <div
                          className={cn(
                            'relative flex h-14 w-full overflow-hidden rounded-xl border-2 transition-all',
                            selected
                              ? 'border-primary ring-2 ring-primary/25'
                              : 'border-border/70 group-hover:border-foreground/30'
                          )}
                          style={{ backgroundColor: t.previewColors.bg }}
                        >
                          {/* Sidebar strip (RTL: right side) */}
                          <div
                            className="flex w-[30%] flex-col gap-1 p-1.5"
                            style={{
                              backgroundColor: sidebarIsDark ? '#121116' : '#efeee9',
                            }}
                          >
                            <span
                              className="h-1 w-4 rounded-full"
                              style={{
                                backgroundColor: sidebarIsDark
                                  ? 'rgba(255,255,255,0.3)'
                                  : 'rgba(0,0,0,0.22)',
                              }}
                            />
                            <span
                              className="h-1 w-3 rounded-full"
                              style={{
                                backgroundColor: sidebarIsDark
                                  ? 'rgba(255,255,255,0.16)'
                                  : 'rgba(0,0,0,0.12)',
                              }}
                            />
                          </div>
                          {/* Canvas strip */}
                          <div className="flex flex-1 flex-col justify-between p-1.5">
                            <div
                              className="h-2.5 w-8 rounded-sm"
                              style={{ backgroundColor: t.previewColors.text, opacity: 0.75 }}
                            />
                            <div className="flex items-center gap-1">
                              <span
                                className="size-2 rounded-full"
                                style={{ backgroundColor: t.previewColors.accent }}
                              />
                              <span
                                className="h-1.5 flex-1 rounded-full"
                                style={{ backgroundColor: t.previewColors.border }}
                              />
                            </div>
                          </div>
                          {selected && (
                            <span className="absolute left-1 top-1 flex size-4 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-sm">
                              <RiCheckLine className="size-2.5" />
                            </span>
                          )}
                        </div>
                        <span
                          className={cn(
                            'text-[11px] leading-4',
                            selected ? 'font-semibold text-foreground' : 'text-muted-foreground'
                          )}
                        >
                          {t.name}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Primary color swatches */}
              <div>
                <div className="mb-1.5 text-[11px] font-semibold text-muted-foreground">
                  رنگ اصلی
                </div>
                <div
                  role="radiogroup"
                  aria-label="رنگ اصلی"
                  className="flex flex-wrap items-center gap-2"
                >
                  {PRIMARY_COLORS.map((color) => {
                    const active = appearance.primaryColor === color.id;
                    return (
                      <button
                        key={color.id}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        title={color.label}
                        onClick={() => updateAppearance({ primaryColor: color.id })}
                        className={cn(
                          'flex size-7 items-center justify-center rounded-full border-2 transition-transform hover:scale-105 cursor-pointer',
                          active ? 'border-foreground scale-105' : 'border-transparent'
                        )}
                      >
                        <span
                          className={cn(
                            'size-5 rounded-full border border-black/10',
                            color.id === 'default' &&
                              'bg-gradient-to-tr from-foreground/80 to-foreground/30'
                          )}
                          style={color.hex ? { backgroundColor: color.hex } : undefined}
                        />
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Text size & Font side by side */}
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <div className="mb-1.5 text-[11px] font-semibold text-muted-foreground">
                    اندازه متن
                  </div>
                  <div
                    role="radiogroup"
                    aria-label="اندازه متن"
                    className="grid grid-cols-3 gap-1.5"
                  >
                    {TEXT_SIZE_OPTIONS.map((opt) => {
                      const active = appearance.textScale === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          onClick={() => updateAppearance({ textScale: opt.id })}
                          className={cn(
                            'flex flex-col items-center justify-center rounded-xl border py-2 transition-colors cursor-pointer',
                            active
                              ? 'border-primary bg-primary/10 text-foreground'
                              : 'border-border/65 bg-secondary/20 text-muted-foreground hover:bg-secondary/50'
                          )}
                        >
                          <span className={cn('font-semibold leading-5', opt.sampleClass)}>آ</span>
                          <span className="mt-0.5 text-[10.5px]">{opt.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <div className="mb-1.5 text-[11px] font-semibold text-muted-foreground">
                    فونت یادداشت و برنامه
                  </div>
                  <div role="radiogroup" aria-label="فونت" className="grid grid-cols-2 gap-1.5">
                    {FONT_OPTIONS.map((opt) => {
                      const active = appearance.font === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          onClick={() => updateAppearance({ font: opt.id })}
                          style={{ fontFamily: opt.fontFamily }}
                          className={cn(
                            'rounded-xl border px-2.5 py-2 text-[11.5px] font-medium transition-colors cursor-pointer',
                            active
                              ? 'border-primary bg-primary/10 text-foreground'
                              : 'border-border/65 bg-secondary/20 text-muted-foreground hover:bg-secondary/50'
                          )}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Display heading font toggle */}
              <label className="flex items-center justify-between gap-3 rounded-xl border border-border/60 bg-secondary/20 px-3 py-2.5 cursor-pointer">
                <div>
                  <div className="text-[12px] font-medium text-foreground">
                    نمایش تیترها با فونت متفاوت
                  </div>
                  <div className="text-[10.5px] text-muted-foreground">
                    تیتر صفحات و یادداشت‌ها با فونت نمایشی مشخص‌تر دیده شوند
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={appearance.displayHeadingFont}
                  onChange={(e) => updateAppearance({ displayHeadingFont: e.target.checked })}
                  className="size-4 accent-primary cursor-pointer"
                />
              </label>
            </div>
          )}

          {/* STEP 3: Sidebar Layout & Daily Rhythm (No morning/noon/evening!) */}
          {step === 2 && (
            <div className="space-y-4">
              <div>
                <h2 className="font-darvish text-[22px] font-semibold leading-8 text-foreground">
                  چیدمان سایدبار و ریتم روز
                </h2>
                <p className="mt-0.5 text-[12px] leading-5 text-muted-foreground">
                  بخش‌هایی که بیشتر استفاده می‌کنی را در سایدبار نگه دار و ساعت روزت را تنظیم کن.
                </p>
              </div>

              {/* Interactive Sidebar Customization + Live Mini Sidebar */}
              <div className="rounded-2xl border border-border/65 bg-secondary/20 p-3.5">
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-[11.5px] font-semibold text-foreground">
                    بخش‌های سایدبار
                  </span>
                  <span className="text-[10.5px] text-muted-foreground">
                    بعداً در «تنظیمات ▸ سایدبار» قابل تغییر است
                  </span>
                </div>
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
                  <div className="flex flex-1 flex-wrap gap-1.5">
                    {SIDEBAR_MODULES.map((item) => {
                      const active = sidebarConfig.visibleNav[item.id];
                      const lockedItem = item.id === 'tasks';
                      return (
                        <button
                          key={item.id}
                          type="button"
                          disabled={lockedItem}
                          onClick={() => toggleSidebarItem(item.id)}
                          className={cn(
                            'inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-[11.5px] font-medium transition-all',
                            lockedItem
                              ? 'border-primary/40 bg-primary/10 text-foreground opacity-85 cursor-default'
                              : active
                                ? 'border-primary bg-primary/10 text-foreground cursor-pointer'
                                : 'border-border/65 bg-background/60 text-muted-foreground hover:text-foreground cursor-pointer'
                          )}
                        >
                          <span
                            className={cn(
                              'flex size-3.5 items-center justify-center rounded-sm border transition-colors',
                              active
                                ? 'border-primary bg-primary text-primary-foreground'
                                : 'border-muted-foreground/40'
                            )}
                          >
                            {active && <RiCheckLine className="size-2.5" />}
                          </span>
                          <span>{item.label}</span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Live Mini Sidebar Visual */}
                  <div className="hidden w-32 shrink-0 flex-col gap-1 rounded-xl border border-border/70 bg-card p-2 sm:flex">
                    {SIDEBAR_MODULES.filter((m) => sidebarConfig.visibleNav[m.id]).map((m) => (
                      <div
                        key={m.id}
                        className="flex items-center gap-1.5 rounded-md px-1.5 py-0.5 text-[10px] text-foreground/85"
                      >
                        <span className="size-1.5 shrink-0 rounded-full bg-primary/70" />
                        <span className="truncate">{m.label}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Daily goal */}
              <div>
                <div className="mb-1.5 text-[11.5px] font-semibold text-foreground">
                  هدف روزانه کارها
                </div>
                <div role="radiogroup" aria-label="هدف روزانه" className="grid grid-cols-4 gap-2">
                  {GOAL_CHOICES.map((goal) => {
                    const active = dailyGoal === goal;
                    return (
                      <button
                        key={goal}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        onClick={() => onDailyGoalChange(goal)}
                        className={cn(
                          'flex h-14 flex-col items-center justify-center rounded-xl border text-[11px] transition-all cursor-pointer',
                          active
                            ? 'border-primary bg-primary/10 text-foreground'
                            : 'border-border/60 text-muted-foreground hover:bg-secondary/50'
                        )}
                      >
                        <span className="font-darvish text-[19px] font-semibold leading-5">
                          {toPersianDigits(goal)}
                        </span>
                        <span>کار</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Week start & Aligned Working hours */}
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <div className="mb-1.5 text-[11.5px] font-semibold text-foreground">
                    روز شروع هفته
                  </div>
                  <div role="radiogroup" aria-label="شروع هفته" className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        { id: 'sat', label: 'شنبه' },
                        { id: 'sun', label: 'یکشنبه' },
                        { id: 'mon', label: 'دوشنبه' },
                      ] as const
                    ).map((opt) => {
                      const active = generalPrefs.weekStart === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          onClick={() => updateGeneralPrefs({ weekStart: opt.id })}
                          className={cn(
                            'flex h-9 items-center justify-center rounded-xl border text-[11.5px] font-medium transition-colors cursor-pointer',
                            active
                              ? 'border-primary bg-primary/10 text-foreground'
                              : 'border-border/60 text-muted-foreground hover:bg-secondary/50'
                          )}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <div className="mb-1.5 text-[11.5px] font-semibold text-foreground">
                    ساعت شروع و پایان روز
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    <div className="relative flex h-9 items-center">
                      <select
                        aria-label="ساعت شروع روز"
                        value={generalPrefs.dayStartHour ?? 8}
                        onChange={(e) =>
                          updateGeneralPrefs({ dayStartHour: Number(e.target.value) })
                        }
                        className="h-9 w-full appearance-none rounded-xl border border-border/70 bg-secondary/25 pe-7 ps-3 text-[11.5px] font-medium leading-9 text-foreground outline-none focus:border-primary cursor-pointer"
                      >
                        {START_HOURS.map((h) => (
                          <option key={h} value={h}>
                            از {formatHourFa(h)}
                          </option>
                        ))}
                      </select>
                      <RiArrowDownSLine className="pointer-events-none absolute left-2 size-4 text-muted-foreground" />
                    </div>

                    <div className="relative flex h-9 items-center">
                      <select
                        aria-label="ساعت پایان روز"
                        value={generalPrefs.dayEndHour ?? 22}
                        onChange={(e) =>
                          updateGeneralPrefs({ dayEndHour: Number(e.target.value) })
                        }
                        className="h-9 w-full appearance-none rounded-xl border border-border/70 bg-secondary/25 pe-7 ps-3 text-[11.5px] font-medium leading-9 text-foreground outline-none focus:border-primary cursor-pointer"
                      >
                        {END_HOURS.map((h) => (
                          <option key={h} value={h}>
                            تا {formatHourFa(h)}
                          </option>
                        ))}
                      </select>
                      <RiArrowDownSLine className="pointer-events-none absolute left-2 size-4 text-muted-foreground" />
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* STEP 4: Pre-checked Suggested Tasks & Habits + Sample Data */}
          {step === 3 && (
            <div className="space-y-4">
              <div>
                <h2 className="font-darvish text-[22px] font-semibold leading-8 text-foreground">
                  اولین کارها و روتین‌هایت
                </h2>
                <p className="mt-0.5 text-[12px] leading-5 text-muted-foreground">
                  موارد پیشنهادی را تیک بزن یا کارهای دلخواه خودت را به فهرست امروز اضافه کن.
                </p>
              </div>

              {/* Checkable suggested tasks & habits */}
              <div className="space-y-1.5">
                {suggestions.map((item) => (
                  <div
                    key={item.id}
                    onClick={() => toggleSuggestion(item.id)}
                    className={cn(
                      'flex items-center justify-between gap-2.5 rounded-xl border px-3 py-2.5 transition-all cursor-pointer',
                      item.checked
                        ? 'border-primary/45 bg-primary/8 text-foreground'
                        : 'border-border/60 bg-secondary/20 text-muted-foreground hover:bg-secondary/35'
                    )}
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span
                        className={cn(
                          'flex size-4.5 shrink-0 items-center justify-center rounded-md border transition-colors',
                          item.checked
                            ? 'border-primary bg-primary text-primary-foreground'
                            : 'border-muted-foreground/45 bg-background'
                        )}
                      >
                        {item.checked && <RiCheckLine className="size-3" />}
                      </span>
                      <span className="truncate text-[12.5px] font-medium">{item.title}</span>
                    </div>

                    <div className="flex shrink-0 items-center gap-1.5">
                      {item.isHabit && (
                        <span className="inline-flex items-center gap-1 rounded-md bg-orange-500/12 px-1.5 py-0.5 text-[10px] font-medium text-orange-500">
                          <RiFireLine className="size-3" />
                          <RiRepeatLine className="size-2.5" />
                          عادت روزانه
                        </span>
                      )}
                      {item.isCustom && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            removeCustomSuggestion(item.id);
                          }}
                          aria-label="حذف"
                          className="rounded p-0.5 text-muted-foreground hover:text-destructive cursor-pointer"
                        >
                          <RiDeleteBinLine className="size-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              {/* Add custom task to the list */}
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addCustomDraft();
                    }
                  }}
                  placeholder="افزودن کار دلخواه به این فهرست…"
                  className="h-9 flex-1 rounded-xl border border-border/70 bg-background px-3 text-[12px] text-foreground outline-none placeholder:text-muted-foreground/70 focus:border-primary"
                />
                <button
                  type="button"
                  onClick={addCustomDraft}
                  disabled={!draft.trim()}
                  aria-label="افزودن"
                  className="flex size-9 shrink-0 items-center justify-center rounded-xl border border-border/70 bg-secondary/50 text-foreground transition-colors hover:bg-secondary disabled:opacity-40 cursor-pointer"
                >
                  <RiAddLine className="size-4" />
                </button>
              </div>

              {/* Sample workspace toggle card */}
              <label className="flex items-start justify-between gap-3 rounded-2xl border border-border/70 bg-secondary/25 p-3.5 cursor-pointer">
                <div className="flex items-start gap-2.5">
                  <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                    <RiSparklingLine className="size-4" />
                  </span>
                  <div>
                    <div className="text-[12.5px] font-semibold text-foreground">
                      شروع با پروژه و یادداشت نمونه
                    </div>
                    <p className="mt-0.5 text-[11px] leading-5 text-muted-foreground">
                      چند کار و یادداشت راهنما با برچسب <span className="font-medium text-foreground">«نمونه»</span> ساخته می‌شود که هر وقت خواستی با یک کلیک از تنظیمات پاک می‌شود.
                    </p>
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={includeSample}
                  onChange={(e) => setIncludeSample(e.target.checked)}
                  className="mt-1 size-4 shrink-0 accent-primary cursor-pointer"
                />
              </label>
            </div>
          )}
        </div>

        {/* Footer navigation */}
        <div className="flex shrink-0 items-center justify-between border-t border-border/60 bg-card/80 px-5 py-3.5 sm:px-6">
          {step > 0 ? (
            <button
              type="button"
              onClick={() => setStep((current) => Math.max(0, current - 1))}
              className="flex items-center gap-1.5 rounded-xl px-3 py-2 text-[12px] font-medium text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground cursor-pointer"
            >
              <RiArrowRightLine className="size-4" />
              <span>قبلی</span>
            </button>
          ) : (
            <span />
          )}

          <button
            type="button"
            disabled={saving}
            onClick={goNext}
            className="flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-[12.5px] font-semibold text-primary-foreground shadow-sm transition-opacity hover:opacity-90 disabled:opacity-60 cursor-pointer"
          >
            <span>{isLast ? (saving ? 'در حال آماده‌سازی…' : 'شروع با جعبه') : 'ادامه'}</span>
            {!isLast && <RiArrowLeftLine className="size-4" />}
          </button>
        </div>
      </div>
    </div>
  );
};
