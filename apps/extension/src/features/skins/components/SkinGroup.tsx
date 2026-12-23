import { useId, type JSX, type ReactNode } from 'react';
import { cn } from '@nightcorify/ui/lib/class-names';
import { skinGroupHeadingClass } from './skin-group-heading';

type SkinGroupProps = Readonly<{
  heading: string;
  count?: string;
  children: ReactNode;
}>;

export function SkinGroup({ heading, count, children }: SkinGroupProps): JSX.Element {
  const headingId = useId();
  return (
    <section aria-labelledby={headingId} className="mt-4">
      <h3 id={headingId} className={cn(skinGroupHeadingClass, 'flex justify-between')}>
        {heading}
        {count === undefined ? null : <span className="text-shade">{count}</span>}
      </h3>
      <ul className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">{children}</ul>
    </section>
  );
}
