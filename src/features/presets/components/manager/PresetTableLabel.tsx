import type { ReactNode } from 'react';

export function PresetTableLabel({ children, title }: Readonly<{ children: ReactNode; title?: string }>) {
  return (
    <span
      className="relative z-1 ml-2 inline-block shrink-0 rounded-sm bg-on/12 px-1 text-xs text-current/82"
      title={title}
    >
      {children}
    </span>
  );
}
