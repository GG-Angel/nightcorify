import type { ComponentProps } from 'react';

export function SectionHeading({ children, ...props }: Readonly<Omit<ComponentProps<'h2'>, 'className'>>) {
  return (
    <h2 {...props} className="mt-3 mb-1 border-b border-line pb-0.5 tracking-heading uppercase">
      {children}
    </h2>
  );
}
