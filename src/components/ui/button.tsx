import React from 'react';
import { cn } from '@/lib/utils';

type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger';
type ButtonSize = 'sm' | 'md' | 'icon' | 'iconSm';

const VARIANTS: Record<ButtonVariant, string> = {
  primary: 'bg-foreground text-background hover:bg-foreground/90',
  secondary: 'bg-secondary/70 text-foreground hover:bg-secondary',
  outline: 'border border-border/70 text-foreground hover:bg-secondary',
  ghost: 'text-muted-foreground hover:bg-secondary hover:text-foreground',
  danger: 'bg-destructive/10 text-destructive hover:bg-destructive/15',
};

const SIZES: Record<ButtonSize, string> = {
  sm: 'h-7 gap-1.5 px-2.5 text-[11.5px]',
  md: 'h-8 gap-1.5 px-3 text-[12px]',
  icon: 'size-8 gap-0',
  iconSm: 'size-7 gap-0',
};

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
}

/**
 * The one action button. Settings, the profile sheet, the saved links page and
 * the box toolbar each had their own padding, radius and hover colour; they
 * share these five variants and four sizes now.
 */
export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'secondary', size = 'sm', className, type = 'button', ...props },
  ref
) {
  return (
    <button
      ref={ref}
      type={type}
      className={cn(
        'inline-flex shrink-0 cursor-pointer items-center justify-center rounded-full font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-40',
        VARIANTS[variant],
        SIZES[size],
        className
      )}
      {...props}
    />
  );
});
