import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { cn } from '@/lib/utils';

export type TooltipSide = 'top' | 'bottom' | 'left' | 'right';

export interface TooltipProps extends Omit<React.HTMLAttributes<HTMLElement>, 'content'> {
  content: React.ReactNode;
  shortcut?: React.ReactNode;
  side?: TooltipSide;
  sideOffset?: number;
  delayDuration?: number;
  disabled?: boolean;
  children: React.ReactElement;
}

/**
 * Shared warm-up timer across all Tooltip instances (like Radix / Antigravity):
 * first hover waits briefly so stray pointer motion stays calm; moving between
 * adjacent controls opens the next tooltip immediately without delay.
 */
let lastCloseTimestamp = 0;
let activeTooltipCount = 0;
const WARM_WINDOW_MS = 280;
const EXIT_DURATION_MS = 100;
const VIEWPORT_PADDING = 8;

interface Coords {
  top: number;
  left: number;
  resolvedSide: TooltipSide;
}

function computePosition(
  triggerRect: DOMRect,
  tipRect: DOMRect,
  preferredSide: TooltipSide,
  offset: number
): Coords {
  const vw = window.innerWidth;
  const vh = window.innerHeight;

  let side = preferredSide;
  if (side === 'top' && triggerRect.top - tipRect.height - offset < VIEWPORT_PADDING) {
    side = 'bottom';
  } else if (side === 'bottom' && triggerRect.bottom + tipRect.height + offset > vh - VIEWPORT_PADDING) {
    side = 'top';
  } else if (side === 'left' && triggerRect.left - tipRect.width - offset < VIEWPORT_PADDING) {
    side = 'right';
  } else if (side === 'right' && triggerRect.right + tipRect.width + offset > vw - VIEWPORT_PADDING) {
    side = 'left';
  }

  let top = 0;
  let left = 0;

  if (side === 'top') {
    top = triggerRect.top - tipRect.height - offset;
    left = triggerRect.left + (triggerRect.width - tipRect.width) / 2;
  } else if (side === 'bottom') {
    top = triggerRect.bottom + offset;
    left = triggerRect.left + (triggerRect.width - tipRect.width) / 2;
  } else if (side === 'left') {
    top = triggerRect.top + (triggerRect.height - tipRect.height) / 2;
    left = triggerRect.left - tipRect.width - offset;
  } else {
    top = triggerRect.top + (triggerRect.height - tipRect.height) / 2;
    left = triggerRect.right + offset;
  }

  left = Math.max(VIEWPORT_PADDING, Math.min(left, vw - tipRect.width - VIEWPORT_PADDING));
  top = Math.max(VIEWPORT_PADDING, Math.min(top, vh - tipRect.height - VIEWPORT_PADDING));

  return { top, left, resolvedSide: side };
}

function assignRef<T>(ref: React.Ref<T> | undefined, value: T | null) {
  if (!ref) return;
  if (typeof ref === 'function') ref(value);
  else (ref as React.MutableRefObject<T | null>).current = value;
}

export const Tooltip = React.forwardRef<HTMLElement, TooltipProps>(function Tooltip(
  {
    content,
    shortcut,
    side = 'bottom',
    sideOffset = 7,
    delayDuration = 320,
    disabled = false,
    children,
    ...forwardedProps
  },
  forwardedRef
) {
  const [mounted, setMounted] = useState(false);
  const [state, setState] = useState<'open' | 'closed'>('closed');
  const [coords, setCoords] = useState<Coords | null>(null);

  const triggerElRef = useRef<HTMLElement | null>(null);
  const tipRef = useRef<HTMLDivElement | null>(null);
  const openTimerRef = useRef<number | null>(null);
  const exitTimerRef = useRef<number | null>(null);
  const isOpenRef = useRef(false);

  const clearTimers = useCallback(() => {
    if (openTimerRef.current !== null) {
      window.clearTimeout(openTimerRef.current);
      openTimerRef.current = null;
    }
    if (exitTimerRef.current !== null) {
      window.clearTimeout(exitTimerRef.current);
      exitTimerRef.current = null;
    }
  }, []);

  const show = useCallback(
    (target: HTMLElement | null, immediate = false) => {
      if (disabled || !content) return;
      if (typeof window !== 'undefined' && !window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
        return;
      }
      triggerElRef.current = target;
      clearTimers();

      const isWarm = activeTooltipCount > 0 || Date.now() - lastCloseTimestamp < WARM_WINDOW_MS;
      const wait = immediate || isWarm ? 0 : delayDuration;

      const openNow = () => {
        if (!isOpenRef.current) {
          isOpenRef.current = true;
          activeTooltipCount += 1;
        }
        setMounted(true);
        setState('open');
      };

      if (wait === 0) {
        openNow();
      } else {
        openTimerRef.current = window.setTimeout(openNow, wait);
      }
    },
    [clearTimers, content, delayDuration, disabled]
  );

  const hide = useCallback(
    (instant = false) => {
      clearTimers();
      if (isOpenRef.current) {
        isOpenRef.current = false;
        activeTooltipCount = Math.max(0, activeTooltipCount - 1);
        lastCloseTimestamp = Date.now();
      }
      if (!mounted) return;
      if (instant) {
        setState('closed');
        setMounted(false);
        return;
      }
      setState('closed');
      exitTimerRef.current = window.setTimeout(() => {
        setMounted(false);
      }, EXIT_DURATION_MS);
    },
    [clearTimers, mounted]
  );

  useLayoutEffect(() => {
    if (!mounted || !triggerElRef.current || !tipRef.current) return;
    const triggerRect = triggerElRef.current.getBoundingClientRect();
    const tipRect = tipRef.current.getBoundingClientRect();
    setCoords(computePosition(triggerRect, tipRect, side, sideOffset));
  }, [mounted, content, shortcut, side, sideOffset]);

  useEffect(() => {
    if (!mounted) return;
    const closeImmediately = () => hide(true);
    window.addEventListener('scroll', closeImmediately, true);
    window.addEventListener('resize', closeImmediately);
    window.addEventListener('pointerdown', closeImmediately, true);
    return () => {
      window.removeEventListener('scroll', closeImmediately, true);
      window.removeEventListener('resize', closeImmediately);
      window.removeEventListener('pointerdown', closeImmediately, true);
    };
  }, [mounted, hide]);

  useEffect(() => {
    if (disabled) hide(true);
  }, [disabled, hide]);

  useEffect(
    () => () => {
      clearTimers();
      if (isOpenRef.current) {
        isOpenRef.current = false;
        activeTooltipCount = Math.max(0, activeTooltipCount - 1);
        lastCloseTimestamp = Date.now();
      }
    },
    [clearTimers]
  );

  const childProps = children.props as Record<string, unknown>;
  const childRef = (children as unknown as { ref?: React.Ref<HTMLElement> }).ref;
  const fwd = forwardedProps as Record<string, unknown>;

  const mergedProps: Record<string, unknown> = {
    ...forwardedProps,
    ...childProps,
    className: cn(fwd.className as string | undefined, childProps.className as string | undefined),
    ref: (node: HTMLElement | null) => {
      triggerElRef.current = node;
      assignRef(forwardedRef, node);
      assignRef(childRef, node);
    },
    onMouseEnter: (event: React.MouseEvent<HTMLElement>) => {
      (fwd.onMouseEnter as ((e: React.MouseEvent<HTMLElement>) => void) | undefined)?.(event);
      (childProps.onMouseEnter as ((e: React.MouseEvent<HTMLElement>) => void) | undefined)?.(event);
      show(event.currentTarget);
    },
    onMouseLeave: (event: React.MouseEvent<HTMLElement>) => {
      (fwd.onMouseLeave as ((e: React.MouseEvent<HTMLElement>) => void) | undefined)?.(event);
      (childProps.onMouseLeave as ((e: React.MouseEvent<HTMLElement>) => void) | undefined)?.(event);
      hide();
    },
    onFocus: (event: React.FocusEvent<HTMLElement>) => {
      (fwd.onFocus as ((e: React.FocusEvent<HTMLElement>) => void) | undefined)?.(event);
      (childProps.onFocus as ((e: React.FocusEvent<HTMLElement>) => void) | undefined)?.(event);
      if (event.currentTarget.matches(':focus-visible')) {
        show(event.currentTarget, true);
      }
    },
    onBlur: (event: React.FocusEvent<HTMLElement>) => {
      (fwd.onBlur as ((e: React.FocusEvent<HTMLElement>) => void) | undefined)?.(event);
      (childProps.onBlur as ((e: React.FocusEvent<HTMLElement>) => void) | undefined)?.(event);
      hide(true);
    },
    onPointerDown: (event: React.PointerEvent<HTMLElement>) => {
      (fwd.onPointerDown as ((e: React.PointerEvent<HTMLElement>) => void) | undefined)?.(event);
      (childProps.onPointerDown as ((e: React.PointerEvent<HTMLElement>) => void) | undefined)?.(event);
      hide(true);
    },
    onClick: (event: React.MouseEvent<HTMLElement>) => {
      (fwd.onClick as ((e: React.MouseEvent<HTMLElement>) => void) | undefined)?.(event);
      (childProps.onClick as ((e: React.MouseEvent<HTMLElement>) => void) | undefined)?.(event);
    },
    onKeyDown: (event: React.KeyboardEvent<HTMLElement>) => {
      (fwd.onKeyDown as ((e: React.KeyboardEvent<HTMLElement>) => void) | undefined)?.(event);
      (childProps.onKeyDown as ((e: React.KeyboardEvent<HTMLElement>) => void) | undefined)?.(event);
    },
  };

  const cloned = React.cloneElement(children, mergedProps);

  return (
    <>
      {cloned}
      {mounted &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={tipRef}
            role="tooltip"
            dir="rtl"
            data-state={state}
            data-side={coords?.resolvedSide ?? side}
            style={{
              position: 'fixed',
              top: coords ? coords.top : -9999,
              left: coords ? coords.left : -9999,
              visibility: coords ? 'visible' : 'hidden',
              zIndex: 960,
            }}
            className="app-tooltip pointer-events-none select-none flex items-center gap-1.5 whitespace-nowrap rounded-[7px] border border-border/80 bg-popover px-2 py-1 font-sans text-[11.5px] font-normal leading-4 text-popover-foreground shadow-lg"
          >
            <span>{content}</span>
            {shortcut ? (
              <kbd className="inline-flex h-[17px] min-w-[17px] items-center justify-center rounded-[4px] border border-border/80 bg-foreground/[0.06] px-1 font-sans text-[10px] font-medium leading-none text-muted-foreground">
                {shortcut}
              </kbd>
            ) : null}
          </div>,
          document.body
        )}
    </>
  );
});
