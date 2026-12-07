// The popup menu adjusts the page height to keep the open menu visible.

import type { ComponentProps, ReactNode, ToggleEvent } from 'react';
import { cn } from '@/lib/class-names';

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
      className="fixed inset-auto top-9 right-3.5 m-0 min-w-37.5 border border-line bg-chrome p-0.75 text-ink shadow-raised"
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
    <Label
      className={cn(
        'bg-bar px-1.5 py-0.75 font-pixel text-xs/normal font-bold text-bar-text',
        Label === 'legend' && 'w-full',
      )}
    >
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
        'block w-full py-0.75 pr-1.5 pl-5 text-left',
        toggle
          ? "relative hover:bg-on hover:text-on-ink aria-pressed:before:absolute aria-pressed:before:-translate-x-3.5 aria-pressed:before:text-xs/4.5 aria-pressed:before:content-['✓']"
          : 'enabled:hover:bg-on enabled:hover:text-on-ink',
      )}
    >
      {children}
    </button>
  );
}
