// The popup menu hangs from the title bar's bottom edge, flush with the power button, and adjusts the page
// height to keep the open menu visible.

import type { ComponentProps, JSX, ToggleEvent } from 'react';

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
}: Readonly<Omit<ComponentProps<'div'>, 'className' | 'popover' | 'onToggle'>>): JSX.Element {
  return (
    <div
      {...props}
      className="border-line bg-chrome text-ink shadow-raised fixed inset-auto top-10.25 right-3.75 m-0 w-40 border p-1"
      popover="auto"
      onToggle={fitPageToMenu}
    >
      {children}
    </div>
  );
}
