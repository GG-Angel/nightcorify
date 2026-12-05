import type { ComponentProps } from 'react';

export function Button({ children, className, type = 'button', ...props }: Readonly<ComponentProps<'button'>>) {
  return (
    <button {...props} type={type} className={className ? `key ${className}` : 'key'}>
      {children}
    </button>
  );
}
