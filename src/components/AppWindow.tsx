import type { ComponentProps, ReactNode } from 'react';
import { cn } from '@/lib/class-names';

export function AppWindow({ children, className, ...props }: Readonly<ComponentProps<'main'>>) {
  return (
    <main {...props} className={cn('border border-line bg-chrome p-1 shadow-raised', className)}>
      {children}
    </main>
  );
}

type TitleBarProps = Readonly<{
  children: ReactNode;
  actions?: ReactNode;
}>;

export function TitleBar({ children, actions }: TitleBarProps) {
  const hasActions = actions !== undefined;
  return (
    <header
      className={cn(
        'flex min-h-7 items-center bg-bar text-bar-text',
        hasActions ? 'justify-between gap-2 pr-0.5 pl-2' : 'px-2',
      )}
    >
      {children}
      {hasActions ? <span className="flex gap-1">{actions}</span> : null}
    </header>
  );
}
