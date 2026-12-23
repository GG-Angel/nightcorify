import type { ComponentProps, JSX } from 'react';
import { cn } from '../lib/class-names';

export function AppWindow({ children, className, ...props }: Readonly<ComponentProps<'main'>>): JSX.Element {
  return (
    <main {...props} className={cn('border-line bg-chrome shadow-raised border p-1', className)}>
      {children}
    </main>
  );
}
