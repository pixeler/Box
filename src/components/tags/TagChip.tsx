import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { RiHashtag } from '@remixicon/react';
import type { Tag } from '@/types/models';
import { cn } from '@/lib/utils';
import { getTagColor, getTagCoverStyle } from './tagTheme';

interface TagChipProps {
  tag: Tag;
  /** Opens the tag page. Ctrl/⌘-click also lands here. */
  onOpen?: (tag: Tag) => void;
  /** A normal click can do something else, such as opening the tag picker. */
  onClick?: (event: React.MouseEvent<HTMLButtonElement>) => void;
  /** A tag is not a link by itself: this only tints the chip. */
  active?: boolean;
  className?: string;
  title?: string;
}

interface PreviewStyle {
  left: number;
  width: number;
  top?: number;
  bottom?: number;
}

/**
 * The one tag chip used by notes, tasks and their editors. A plain click opens
 * a small preview; the preview's title opens the tag page. Ctrl/⌘-click on the
 * chip goes straight there. The chip itself is inline and only as wide as its
 * name.
 */
export const TagChip: React.FC<TagChipProps> = ({
  tag,
  onOpen,
  onClick,
  active = false,
  className,
  title,
}) => {
  const [liveTag, setLiveTag] = useState(tag);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewStyle, setPreviewStyle] = useState<PreviewStyle | null>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const previewRef = useRef<HTMLDivElement>(null);
  const openTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => setLiveTag(tag), [tag]);

  const clearTimers = () => {
    if (openTimer.current) clearTimeout(openTimer.current);
    if (closeTimer.current) clearTimeout(closeTimer.current);
    openTimer.current = null;
    closeTimer.current = null;
  };

  useEffect(() => () => clearTimers(), []);

  useEffect(() => {
    if (!previewOpen) return;
    const close = () => setPreviewOpen(false);
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close();
    };
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (buttonRef.current?.contains(target) || previewRef.current?.contains(target)) return;
      close();
    };
    const onScroll = (event: Event) => {
      // Scrolling the palette inside the card must not close the card.
      if (previewRef.current?.contains(event.target as Node)) return;
      close();
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('scroll', onScroll, true);
    window.addEventListener('resize', close);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('resize', close);
    };
  }, [previewOpen]);

  const placePreview = () => {
    const rect = buttonRef.current?.getBoundingClientRect();
    if (!rect) return;
    const width = Math.min(286, window.innerWidth - 20);
    const left = Math.min(
      Math.max(10, rect.left + rect.width / 2 - width / 2),
      window.innerWidth - width - 10
    );
    const below = window.innerHeight - rect.bottom > 390 || rect.top < 390;
    setPreviewStyle({
      left,
      width,
      ...(below
        ? { top: rect.bottom + 6 }
        : { bottom: window.innerHeight - rect.top + 6 }),
    });
  };

  const showPreview = () => {
    if (closeTimer.current) clearTimeout(closeTimer.current);
    closeTimer.current = null;
    if (openTimer.current) clearTimeout(openTimer.current);
    openTimer.current = setTimeout(() => {
      placePreview();
      setPreviewOpen(true);
    }, 180);
  };

  const scheduleClose = () => {
    if (openTimer.current) clearTimeout(openTimer.current);
    openTimer.current = null;
    if (closeTimer.current) clearTimeout(closeTimer.current);
    closeTimer.current = setTimeout(() => setPreviewOpen(false), 160);
  };

  const keepPreviewOpen = () => {
    if (closeTimer.current) clearTimeout(closeTimer.current);
    closeTimer.current = null;
  };

  const openTag = () => {
    setPreviewOpen(false);
    onOpen?.(liveTag);
  };

  const color = getTagColor(liveTag);
  const cover = getTagCoverStyle(liveTag.cover);
  const description = liveTag.description?.trim();

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        onMouseEnter={showPreview}
        onMouseLeave={scheduleClose}
        onFocus={showPreview}
        onClick={(event) => {
          event.stopPropagation();
          if ((event.ctrlKey || event.metaKey) && onOpen) {
            event.preventDefault();
            openTag();
            return;
          }
          if (onClick) {
            setPreviewOpen(false);
            onClick(event);
            return;
          }
          placePreview();
          setPreviewOpen(true);
        }}
        title={title ?? `#${liveTag.name} — برای پیش‌نمایش کلیک کن`}
        aria-label={`برچسب ${liveTag.name}`}
        aria-haspopup="dialog"
        className={cn(
          'inline-flex max-w-full cursor-pointer items-center gap-1 whitespace-nowrap rounded-full px-1.5 py-[3px] text-[11px] font-medium transition-colors',
          active
            ? cn('bg-transparent', color.text, 'hover:bg-foreground/[0.05]')
            : 'text-muted-foreground hover:bg-foreground/[0.05] hover:text-foreground',
          className
        )}
      >
        <RiHashtag aria-hidden="true" className={cn('size-3 shrink-0', color.text)} />
        <span className="truncate">{liveTag.name}</span>
      </button>

      {previewOpen &&
        previewStyle &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={previewRef}
            dir="rtl"
            role="dialog"
            aria-label={`پیش‌نمایش ${liveTag.name}`}
            onMouseEnter={keepPreviewOpen}
            onMouseLeave={scheduleClose}
            onPointerDown={(event) => event.stopPropagation()}
            onClick={(event) => event.stopPropagation()}
            style={previewStyle}
            className="fixed z-[var(--z-popover)] max-h-[min(78vh,430px)] overflow-y-auto rounded-2xl border border-border/70 bg-popover p-3 font-sans text-popover-foreground shadow-2xl"
          >
            {cover && (
              <div
                className="-mx-3 -mt-3 mb-2.5 h-16 overflow-hidden rounded-t-2xl border-b border-border/40"
                style={cover.style}
              />
            )}

            <div className="flex min-w-0 items-center gap-1.5">
              <RiHashtag aria-hidden="true" className={cn('size-4 shrink-0', color.text)} />
              {onOpen ? (
                <button
                  type="button"
                  onClick={openTag}
                  title={`رفتن به صفحهٔ #${liveTag.name}`}
                  className="min-w-0 truncate rounded text-right text-[12.5px] font-semibold text-foreground underline-offset-2 transition-colors hover:text-foreground/70 hover:underline"
                >
                  {liveTag.name}
                </button>
              ) : (
                <p className="min-w-0 truncate text-[12.5px] font-semibold text-foreground">
                  {liveTag.name}
                </p>
              )}
            </div>

            {description && (
              <p className="mt-1 line-clamp-3 text-[11px] leading-5 text-muted-foreground">
                {description}
              </p>
            )}
          </div>,
          document.body
        )}
    </>
  );
};
