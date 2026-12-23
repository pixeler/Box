import React from 'react';
import type { ProfileViewProps } from '@/components/profile/settingsTypes';
import { SettingsView } from './SettingsView';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/dialog';
import { RiCloseLine } from '@remixicon/react';
import { Button } from '@/components/ui/button';
import { useOverlayLayer } from '@/lib/overlayLayer';

interface SettingsDialogProps extends Omit<ProfileViewProps, 'variant'> {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/**
 * 2-column Settings window (categories rail + scrollable section pane).
 */
export const SettingsDialog: React.FC<SettingsDialogProps> = ({
  open,
  onOpenChange,
  currentTheme,
  onThemeChange,
  enableDaySections,
  onEnableDaySectionsChange,
  dailyTaskGoal,
  onDailyTaskGoalChange,
  onOpenAuthModal,
  initialSection,
}) => {
  const { zIndex } = useOverlayLayer(open);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        overlayProps={{ style: { zIndex } }}
        style={{ zIndex: zIndex + 1 }}
        onOpenAutoFocus={(event) => event.preventDefault()}
        className="flex h-[min(700px,calc(100dvh-32px))] w-[calc(100vw-24px)] max-w-[920px] flex-col gap-0 overflow-hidden p-0 max-sm:h-dvh max-sm:w-screen max-sm:max-w-none max-sm:rounded-none max-sm:border-0 [&>button]:hidden"
      >
        <header className="flex shrink-0 items-center justify-between gap-3 border-b border-border/70 px-5 pb-3 pt-[calc(env(safe-area-inset-top,0px)+14px)] sm:px-6 sm:py-4">
          <div className="min-w-0">
            <DialogTitle className="truncate font-darvish text-[20px] font-semibold leading-7 tracking-normal text-foreground sm:text-[22px]">
              تنظیمات
            </DialogTitle>
            <DialogDescription className="mt-0.5 truncate text-[12px] leading-5 text-muted-foreground">
              ظاهر، سایدبار، عمومی، اعلان‌ها، همگام‌سازی و داده‌ها
            </DialogDescription>
          </div>
          <DialogClose asChild>
            <Button variant="ghost" size="icon" aria-label="بستن تنظیمات" className="rounded-full">
              <RiCloseLine className="size-5" />
            </Button>
          </DialogClose>
        </header>

        <div className="min-h-0 flex-1 overflow-hidden">
          <SettingsView
            currentTheme={currentTheme}
            onThemeChange={onThemeChange}
            enableDaySections={enableDaySections}
            onEnableDaySectionsChange={onEnableDaySectionsChange}
            dailyTaskGoal={dailyTaskGoal}
            onDailyTaskGoalChange={onDailyTaskGoalChange}
            onOpenAuthModal={onOpenAuthModal}
            initialSection={initialSection}
          />
        </div>
      </DialogContent>
    </Dialog>
  );
};
