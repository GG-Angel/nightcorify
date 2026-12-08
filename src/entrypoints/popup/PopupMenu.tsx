// The popup menu hangs from the title bar's bottom edge, flush with the power button, and adjusts the page
// height to keep the open menu visible.

import type { ComponentProps, ReactNode, ToggleEvent } from 'react';
import { cn } from '@/lib/class-names';
import { PixelIcon } from '@/components/PixelIcon';

function fitPageToMenu({ currentTarget: menu, newState }: ToggleEvent<HTMLDivElement>) {
  const page = document.documentElement.style;
  if (newState !== 'open') {
    page.removeProperty('min-height');
    return;
  }
  const margin = Number.parseFloat(getComputedStyle(document.body).paddingBottom);
  page.minHeight = `${Math.ceil(menu.getBoundingClientRect().bottom + margin)}px`;
}

export function PopupMenu({
  children,
  ...props
}: Readonly<Omit<ComponentProps<'div'>, 'className' | 'popover' | 'onToggle'>>) {
  return (
    <div
      {...props}
      className="fixed inset-auto top-10.25 right-3.75 m-0 min-w-40 border border-line bg-chrome p-1 text-ink shadow-raised"
      popover="auto"
      onToggle={fitPageToMenu}
    >
      {children}
    </div>
  );
}

type MenuLabelProps = Readonly<{
  as?: 'legend' | 'p';
  children: ReactNode;
}>;

export function MenuLabel({ as: Label = 'p', children }: MenuLabelProps) {
  return (
    <Label className={cn('bg-bar px-2 py-0.75 text-bar-text not-first:mt-1', Label === 'legend' && 'w-full')}>
      {children}
    </Label>
  );
}

export function MenuItem({ children, ...props }: Readonly<Omit<ComponentProps<'button'>, 'className' | 'type'>>) {
  const toggle = props['aria-pressed'] !== undefined;
  return (
    <button
      {...props}
      type="button"
      className={cn(
        'block w-full py-0.75 pr-2 text-left enabled:hover:bg-on enabled:hover:text-on-ink',
        toggle ? 'relative pl-6' : 'pl-2',
      )}
    >
      {props['aria-pressed'] === true && <PixelIcon name="check" className="absolute top-1.5 left-2" />}
      {children}
    </button>
  );
}
