import React, { useEffect, useState } from 'react';
import {
  RiArrowLeftSLine,
  RiArrowRightSLine,
  RiCalendar2Line,
  RiCheckboxBlankLine,
  RiCloseLine,
  RiFileCopyLine,
  RiFileList2Line,
  RiInboxLine,
  RiLayoutLeftLine,
  RiSubtractLine,
} from '@remixicon/react';
import { PanelRight } from 'lucide-react';
import { desktop } from '@/lib/desktop';
import { shortcutAria, shortcutLabel } from '@/lib/platform';
import { Tooltip } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';

export type UtilityPanelTab = 'inbox' | 'calendar';

interface TopUtilityBarProps {
  canGoBack: boolean;
  canGoForward: boolean;
  onBack: () => void;
  onForward: () => void;
  onToggleSidebar: () => void;
  sidebarCollapsed: boolean;
  sidePanelOpen: boolean;
  activeUtilityTab: UtilityPanelTab | null;
  overviewVisible: boolean;
  onSelectUtilityTab: (tab: UtilityPanelTab) => void;
  onToggleOverview: () => void;
  onToggleSidePanel: () => void;
}

/**
 * Fixed global top bar across tablet & desktop:
 * - Start (right in RTL): OS window controls (desktop) & sidebar toggle
 * - Main content bar: back/forward history and global breadcrumb slot
 * - End (left in RTL): All Tasks, Mini Calendar, Overview launcher toggle,
 *   and Side Panel toggle.
 */
export const TopUtilityBar: React.FC<TopUtilityBarProps> = ({
  canGoBack,
  canGoForward,
  onBack,
  onForward,
  onToggleSidebar,
  sidebarCollapsed,
  sidePanelOpen,
  activeUtilityTab,
  overviewVisible,
  onSelectUtilityTab,
  onToggleOverview,
  onToggleSidePanel,
}) => {
  const [isMaximized, setIsMaximized] = useState(false);
  const bridge = desktop;

  useEffect(() => {
    if (!bridge) return;
    let cancelled = false;
    bridge.isMaximized().then((value) => {
      if (!cancelled) setIsMaximized(value);
    });
    const unsubscribe = bridge.onMaximizedChange(setIsMaximized);
    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [bridge]);

  const circleBtnClass =
    'desktop-no-drag flex size-7 shrink-0 items-center justify-center rounded-full bg-secondary/70 text-muted-foreground outline-none transition-colors hover:bg-secondary hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-35 cursor-pointer';

  const activeBtnClass =
    'bg-foreground/12 text-foreground ring-1 ring-border/70 hover:bg-foreground/18';

  const windowControlClass =
    'desktop-no-drag flex h-10 w-9 items-center justify-center text-muted-foreground transition-colors hover:bg-foreground/[0.06] hover:text-foreground focus-visible:outline-none cursor-pointer';

  return (
    <header
      dir="rtl"
      onDoubleClick={
        bridge
          ? (e) => {
              if ((e.target as HTMLElement).closest('button, a, input, [role="button"]')) return;
              bridge.toggleMaximize();
            }
          : undefined
      }
      className={cn(
        'app-top-utility-bar relative z-30 flex h-10 w-full shrink-0 select-none items-center justify-between gap-2 bg-sidebar px-2.5 text-sidebar-foreground',
        bridge && 'desktop-titlebar'
      )}
    >
      {/* Sidebar-aligned band (right in RTL): OS controls (desktop) & sidebar toggle */}
      <div
        className="flex shrink-0 items-center gap-1.5"
        style={
          !sidebarCollapsed
            ? { width: 'calc(var(--app-sidebar-width, 264px) - 10px)' }
            : undefined
        }
      >
        {bridge && (
          <div dir="ltr" className="-ms-2.5 flex h-10 shrink-0 items-center">
            <Tooltip content="کوچک کردن" side="bottom">
              <button
                type="button"
                className={windowControlClass}
                onClick={() => bridge.minimize()}
                aria-label="کوچک کردن پنجره"
              >
                <RiSubtractLine className="size-3.5" />
              </button>
            </Tooltip>
            <Tooltip content={isMaximized ? 'بازگرداندن' : 'بزرگ کردن'} side="bottom">
              <button
                type="button"
                className={windowControlClass}
                onClick={() => bridge.toggleMaximize()}
                aria-label={isMaximized ? 'بازگرداندن پنجره' : 'بزرگ کردن پنجره'}
              >
                {isMaximized ? (
                  <RiFileCopyLine className="size-3" />
                ) : (
                  <RiCheckboxBlankLine className="size-3" />
                )}
              </button>
            </Tooltip>
            <Tooltip content="بستن" side="bottom">
              <button
                type="button"
                className={`${windowControlClass} hover:bg-rose-600 hover:text-white`}
                onClick={() => bridge.close()}
                aria-label="بستن پنجره"
              >
                <RiCloseLine className="size-3.5" />
              </button>
            </Tooltip>
          </div>
        )}

        <Tooltip
          content={sidebarCollapsed ? 'باز کردن سایدبار' : 'بستن سایدبار'}
          shortcut={shortcutLabel('B')}
          side="bottom"
        >
          <button
            type="button"
            onClick={onToggleSidebar}
            aria-label={sidebarCollapsed ? 'باز کردن سایدبار' : 'بستن سایدبار'}
            aria-expanded={!sidebarCollapsed}
            aria-keyshortcuts={shortcutAria('B')}
            className={circleBtnClass}
          >
            <PanelRight className="size-3.5" />
          </button>
        </Tooltip>
      </div>

      {/* Main container top bar: Back, Forward, and global Breadcrumb / Navigation slot */}
      <div className="flex h-full min-w-0 flex-1 items-center gap-1.5">
        <Tooltip content="بازگشت" side="bottom" disabled={!canGoBack}>
          <button
            type="button"
            onClick={onBack}
            disabled={!canGoBack}
            aria-label="بازگشت"
            className={circleBtnClass}
          >
            <RiArrowRightSLine className="size-4" />
          </button>
        </Tooltip>

        <Tooltip content="جلو" side="bottom" disabled={!canGoForward}>
          <button
            type="button"
            onClick={onForward}
            disabled={!canGoForward}
            aria-label="جلو"
            className={circleBtnClass}
          >
            <RiArrowLeftSLine className="size-4" />
          </button>
        </Tooltip>

        <div
          id="app-header-slot"
          className="desktop-drag-slot flex h-full min-w-0 flex-1 items-center overflow-hidden ps-1"
        />
      </div>

      {/* End (left in RTL): All Tasks, Mini Calendar, Overview launcher, Side Panel toggle */}
      <div className="flex shrink-0 items-center gap-1.5">
        <Tooltip content="همه کارها" side="bottom">
          <button
            type="button"
            onClick={() => onSelectUtilityTab('inbox')}
            aria-label="همه کارها"
            aria-pressed={sidePanelOpen && activeUtilityTab === 'inbox'}
            className={cn(
              circleBtnClass,
              sidePanelOpen && activeUtilityTab === 'inbox' && activeBtnClass
            )}
          >
            <RiInboxLine className="size-3.5" />
          </button>
        </Tooltip>

        <Tooltip content="تقویم کوچک" side="bottom">
          <button
            type="button"
            onClick={() => onSelectUtilityTab('calendar')}
            aria-label="تقویم کوچک"
            aria-pressed={sidePanelOpen && activeUtilityTab === 'calendar'}
            className={cn(
              circleBtnClass,
              sidePanelOpen && activeUtilityTab === 'calendar' && activeBtnClass
            )}
          >
            <RiCalendar2Line className="size-3.5" />
          </button>
        </Tooltip>

        <Tooltip
          content={!sidePanelOpen && overviewVisible ? 'مخفی کردن نمای کلی' : 'نمایش نمای کلی'}
          side="bottom"
        >
          <button
            type="button"
            onClick={onToggleOverview}
            aria-label="نمای کلی پنل کناری"
            aria-pressed={!sidePanelOpen && overviewVisible}
            className={cn(circleBtnClass, !sidePanelOpen && overviewVisible && activeBtnClass)}
          >
            <RiFileList2Line className="size-3.5" />
          </button>
        </Tooltip>

        <Tooltip
          content={sidePanelOpen ? 'بستن پنل کناری' : 'باز کردن پنل کناری'}
          side="bottom"
        >
          <button
            type="button"
            onClick={onToggleSidePanel}
            aria-label={sidePanelOpen ? 'بستن پنل کناری' : 'باز کردن پنل کناری'}
            aria-expanded={sidePanelOpen}
            className={cn(circleBtnClass, sidePanelOpen && activeBtnClass)}
          >
            <RiLayoutLeftLine className="size-3.5" />
          </button>
        </Tooltip>
      </div>
    </header>
  );
};
