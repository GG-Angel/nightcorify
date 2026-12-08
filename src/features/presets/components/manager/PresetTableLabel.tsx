import type { ReactNode } from 'react';

export function PresetTableLabel({ children, title }: Readonly<{ children: ReactNode; title?: string }>) {
  return (
    <span className="bg-on/12 relative z-1 ml-2 inline-block shrink-0 rounded-xs px-1 text-current/72" title={title}>
      {children}
    </span>
  );
}
