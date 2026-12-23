import type { JSX, ReactNode } from 'react';
import { cn } from '@nightcorify/ui/lib/class-names';

type MenuLabelProps = Readonly<{
  as?: 'legend' | 'p';
  children: ReactNode;
}>;

export function MenuLabel({ as: Label = 'p', children }: MenuLabelProps): JSX.Element {
  return (
    <Label className={cn('bg-bar text-bar-text px-2 py-0.75 not-first:mt-1', Label === 'legend' && 'w-full')}>
      {children}
    </Label>
  );
}
