import type { ComponentProps, ReactNode } from 'react';
import { cn } from '@/lib/class-names';

export function AppWindow({ children, className, ...props }: Readonly<ComponentProps<'main'>>) {
  return (
    <main {...props} className={cn('border-line bg-chrome shadow-raised border p-1', className)}>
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
        'bg-bar text-bar-text flex min-h-7 items-center',
        hasActions ? 'justify-between gap-2 pr-0.5 pl-2' : 'px-2',
      )}
    >
      {children}
      {hasActions ? <span className="flex gap-1">{actions}</span> : null}
    </header>
  );
}
