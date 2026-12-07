import type { ComponentProps } from 'react';
import { cn } from '@/lib/class-names';

type ButtonProps = ComponentProps<'button'> & { primary?: boolean };

export function Button({ children, className, primary, type = 'button', ...props }: Readonly<ButtonProps>) {
  return (
    <button
      {...props}
      type={type}
      className={cn(
        'grid place-items-center rounded-xs border border-line bg-button text-ink shadow-key enabled:active:translate-y-px aria-pressed:bg-on aria-pressed:text-on-ink aria-pressed:shadow-key-pressed',
        primary ? 'enabled:bg-on enabled:text-on-ink' : 'enabled:not-aria-pressed:hover:bg-white',
        className,
      )}
    >
      {children}
    </button>
  );
}
