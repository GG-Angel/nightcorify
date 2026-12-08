import type { ComponentProps, JSX } from 'react';
import { cn } from '@/lib/class-names';

type StatusLightProps = Readonly<{
  id?: string;
  mode?: string;
}>;

// The top margin centers the light on the first 18px line of the text beside it.
export function StatusLight({ id, mode }: StatusLightProps): JSX.Element {
  return (
    <span
      id={id}
      className="border-line bg-shade data-[mode=live]:bg-live data-[mode=notice]:bg-notice mt-0.75 size-3 flex-none border"
      aria-hidden="true"
      data-mode={mode}
    />
  );
}

export function NoticeMessage({ children, className, ...props }: Readonly<ComponentProps<'p'>>): JSX.Element {
  return (
    <p {...props} className={cn('flex items-start gap-2', className)}>
      <StatusLight mode="notice" />
      <span className="min-w-0">{children}</span>
    </p>
  );
}
