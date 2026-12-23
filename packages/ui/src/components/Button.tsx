import type { ComponentProps, JSX } from 'react';
import { cn } from '../lib/class-names';
import { PixelIcon, type PixelIconName } from './PixelIcon';

const sizeClass = {
  regular: 'h-6 px-2',
  large: 'h-7 px-3',
  icon: 'size-6',
} as const;

type ButtonProps = ComponentProps<'button'> & {
  primary?: boolean;
  size?: keyof typeof sizeClass;
  icon?: PixelIconName;
};

export function Button({
  children,
  className,
  primary,
  icon,
  size = 'regular',
  type = 'button',
  ...props
}: Readonly<ButtonProps>): JSX.Element {
  return (
    <button
      {...props}
      type={type}
      className={cn(
        'border-line bg-button text-ink shadow-key aria-pressed:bg-on aria-pressed:text-on-ink aria-pressed:shadow-key-pressed grid place-items-center rounded-xs border enabled:active:translate-y-px',
        sizeClass[size],
        icon && 'grid-flow-col gap-2',
        primary
          ? 'enabled:bg-on enabled:text-on-ink enabled:hover:bg-on-hover'
          : 'enabled:not-aria-pressed:hover:bg-button-hover',
        className,
      )}
    >
      {icon ? <PixelIcon name={icon} /> : null}
      {children}
    </button>
  );
}
