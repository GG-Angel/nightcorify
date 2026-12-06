import type { ComponentProps } from 'react';
import { cn } from '@/lib/cn';

export function Button({ children, className, type = 'button', ...props }: Readonly<ComponentProps<'button'>>) {
  return (
    <button {...props} type={type} className={cn('key', className)}>
      {children}
    </button>
  );
}
