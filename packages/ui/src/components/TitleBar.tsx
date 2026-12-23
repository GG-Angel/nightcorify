import type { JSX, ReactNode } from 'react';
import { cn } from '../lib/class-names';

type TitleBarProps = Readonly<{
  children: ReactNode;
  actions?: ReactNode;
}>;

export function TitleBar({ children, actions }: TitleBarProps): JSX.Element {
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
