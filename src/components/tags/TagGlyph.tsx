import React from 'react';
import { RiHashtag } from '@remixicon/react';
import type { Tag } from '@/types/models';
import { cn } from '@/lib/utils';
import { getTagColor } from './tagTheme';

type TagGlyphSize = 'sm' | 'md' | 'lg';

const FRAME: Record<TagGlyphSize, string> = {
  sm: 'size-6 rounded-md',
  md: 'size-8 rounded-lg',
  lg: 'size-14 rounded-2xl',
};

const ICON: Record<TagGlyphSize, string> = {
  sm: 'size-3',
  md: 'size-4',
  lg: 'size-6',
};

interface TagGlyphProps {
  tag?: Pick<Tag, 'id' | 'name' | 'color'> | null;
  size?: TagGlyphSize;
  /** False drops the tinted square and shows only the coloured hash. */
  framed?: boolean;
  className?: string;
  iconClassName?: string;
}

export const TagGlyph: React.FC<TagGlyphProps> = ({
  tag,
  size = 'md',
  framed = true,
  className,
  iconClassName,
}) => {
  const color = getTagColor(tag);
  return (
    <span
      className={cn(
        'flex shrink-0 items-center justify-center',
        framed && [FRAME[size], color.tint],
        className
      )}
    >
      <RiHashtag className={cn(ICON[size], color.text, iconClassName)} />
    </span>
  );
};
