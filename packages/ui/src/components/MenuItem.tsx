import type { ComponentProps, JSX } from 'react';
import { cn } from '../lib/class-names';
import { PixelIcon, type PixelIconName } from './PixelIcon';

type MenuItemProps = Readonly<Omit<ComponentProps<'button'>, 'className' | 'type'> & { icon?: PixelIconName }>;

export function MenuItem({ children, icon, ...props }: MenuItemProps): JSX.Element {
  const marker = props['aria-pressed'] === true ? 'check' : icon;
  return (
    <button
      {...props}
      type="button"
      className={cn(
        'enabled:hover:bg-on enabled:hover:text-on-ink relative block w-full truncate py-0.75 pr-2 pl-6 text-left',
      )}
    >
      {marker ? <PixelIcon name={marker} className="absolute top-1.5 left-2" /> : null}
      {children}
    </button>
  );
}
