import type { ComponentProps } from 'react';

export function EffectPanel({ children, className = '', ...props }: Readonly<ComponentProps<'div'>>) {
  return (
    <div {...props} className={`border-t border-dashed border-shade px-2.5 text-text ${className}`}>
      {children}
    </div>
  );
}
