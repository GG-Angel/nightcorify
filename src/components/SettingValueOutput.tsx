import type { ComponentProps } from 'react';

export function SettingValueOutput({ children, ...props }: Readonly<Omit<ComponentProps<'output'>, 'className'>>) {
  return (
    <output
      aria-live="off"
      {...props}
      className="rounded-xs bg-button px-1 py-px text-center whitespace-nowrap text-ink"
    >
      {children}
    </output>
  );
}
