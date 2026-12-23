import type { ComponentProps, JSX } from 'react';
import { cn } from '../lib/class-names';
import { StatusLight } from './StatusLight';

export function NoticeMessage({ children, className, ...props }: Readonly<ComponentProps<'p'>>): JSX.Element {
  return (
    <p {...props} className={cn('flex items-start gap-2', className)}>
      <StatusLight mode="notice" />
      <span className="min-w-0">{children}</span>
    </p>
  );
}
