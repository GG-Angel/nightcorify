import type { ComponentProps, JSX } from 'react';

export function SettingValueOutput({
  children,
  ...props
}: Readonly<Omit<ComponentProps<'output'>, 'className'>>): JSX.Element {
  return (
    <output
      aria-live="off"
      {...props}
      className="bg-button text-ink rounded-xs px-2 py-px text-center whitespace-nowrap"
    >
      {children}
    </output>
  );
}
