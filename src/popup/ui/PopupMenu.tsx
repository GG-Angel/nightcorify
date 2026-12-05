import type { ComponentProps, ReactNode } from 'react';

export function PopupMenu({ children, ...props }: Readonly<Omit<ComponentProps<'div'>, 'className' | 'popover'>>) {
  return (
    <div {...props} className="raised fixed inset-auto top-9 right-3.5 m-0 min-w-37.5 p-0.75 text-ink" popover="auto">
      {children}
    </div>
  );
}

type MenuLabelProps = Readonly<{
  as?: 'legend' | 'p';
  children: ReactNode;
}>;

export function MenuLabel({ as: Label = 'p', children }: MenuLabelProps) {
  const width = Label === 'legend' ? 'w-full ' : '';
  return (
    <Label className={`${width}bg-bar px-1.5 py-0.75 font-pixel text-xs/normal font-bold text-bar-text`}>
      {children}
    </Label>
  );
}

export function MenuItem({ children, ...props }: Readonly<Omit<ComponentProps<'button'>, 'className' | 'type'>>) {
  const state =
    props['aria-pressed'] === undefined
      ? 'enabled:hover:bg-on enabled:hover:text-on-ink'
      : "relative hover:bg-on hover:text-on-ink aria-pressed:before:absolute aria-pressed:before:-translate-x-3.5 aria-pressed:before:content-['✓']";

  return (
    <button {...props} type="button" className={`block w-full py-0.75 pr-1.5 pl-5 text-left ${state}`}>
      {children}
    </button>
  );
}
