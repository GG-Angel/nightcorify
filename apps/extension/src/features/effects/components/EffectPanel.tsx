import type { ComponentProps, JSX } from 'react';
import { cn } from '@nightcorify/ui/lib/class-names';

export function EffectPanel({ children, className, ...props }: Readonly<ComponentProps<'div'>>): JSX.Element {
  return (
    <div {...props} className={cn('border-shade text-text border-t border-dashed p-2', className)}>
      {children}
    </div>
  );
}
