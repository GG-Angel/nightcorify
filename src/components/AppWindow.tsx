import type { ComponentProps, ReactNode } from 'react';
import { Button } from './Button';
import { cn } from '@/lib/class-names';

export function AppWindow({ children, className, ...props }: Readonly<ComponentProps<'main'>>) {
  return (
    <main {...props} className={cn('border border-line bg-chrome p-0.75 shadow-raised', className)}>
      {children}
    </main>
  );
}

type TitleBarProps = Readonly<{
  children: ReactNode;
  actions?: ReactNode;
}>;

export function TitleBar({ children, actions }: TitleBarProps) {
  return (
    <header
      className={cn(
        'bg-bar font-pixel text-xs/normal font-bold text-bar-text',
        actions ? 'flex min-h-6.5 items-center justify-between py-0.5 pr-0.5 pl-1.75 tracking-title' : 'px-1.75 py-1',
      )}
    >
      {children}
      {actions && <span className="flex gap-0.75">{actions}</span>}
    </header>
  );
}

export function ToolbarButton({ children, ...props }: Readonly<Omit<ComponentProps<typeof Button>, 'className'>>) {
  return (
    <Button {...props} className="h-5.5 min-w-7 px-1.5">
      {children}
    </Button>
  );
}
