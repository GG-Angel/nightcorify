import { cn } from '@nightcorify/ui/lib/class-names';
import type { JSX } from 'react';

type PresetDuplicateNumberProps = Readonly<{
  number?: number | undefined;
  className?: string;
}>;

export function PresetDuplicateNumber({ number, className }: PresetDuplicateNumberProps): JSX.Element | null {
  return number === undefined ? null : <span className={cn('text-current/72', className)}>{number}</span>;
}
