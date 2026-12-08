import type { ComponentProps } from 'react';

export function SectionHeading({ children, ...props }: Readonly<Omit<ComponentProps<'h2'>, 'className'>>) {
  return (
    <h2 {...props} className="border-line tracking-heading mt-3 mb-1 border-b pb-0.5 uppercase">
      {children}
    </h2>
  );
}
