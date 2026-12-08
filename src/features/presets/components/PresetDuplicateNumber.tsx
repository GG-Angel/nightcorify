import { cn } from '@/lib/class-names';

type PresetDuplicateNumberProps = Readonly<{
  number?: number;
  className?: string;
}>;

export function PresetDuplicateNumber({ number, className }: PresetDuplicateNumberProps) {
  return number === undefined ? null : <span className={cn('text-current/72', className)}>{number}</span>;
}
