import type { ComponentProps, JSX } from 'react';

export function SectionHeading({ children, ...props }: Readonly<Omit<ComponentProps<'h2'>, 'className'>>): JSX.Element {
  return (
    <h2 {...props} className="border-line tracking-heading mt-3 mb-1 border-b pb-0.5 uppercase">
      {children}
    </h2>
  );
}
