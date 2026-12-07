import type { ComponentProps } from 'react';
import { cn } from '@/lib/class-names';

export function EffectPanel({ children, className, ...props }: Readonly<ComponentProps<'div'>>) {
  return (
    <div {...props} className={cn('border-t border-dashed border-shade px-2.5 text-text', className)}>
      {children}
    </div>
  );
}
