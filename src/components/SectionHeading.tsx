import type { ComponentProps } from 'react';

export function SectionHeading({ children, ...props }: Readonly<Omit<ComponentProps<'h2'>, 'className'>>) {
  return (
    <h2 {...props} className="mt-1.5 mb-0.75 border-b border-line px-0.5 pb-0.5 tracking-heading uppercase">
      {children}
    </h2>
  );
}
