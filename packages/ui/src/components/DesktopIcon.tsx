import type { JSX } from 'react';
import { cn } from '../lib/class-names';

type DesktopIconProps = Readonly<{
  iconClassName: string;
  label: string;
  href?: string;
}>;

export function DesktopIcon({ iconClassName, label, href }: DesktopIconProps): JSX.Element {
  const layoutClass = 'hover:bg-button/25 flex flex-col items-center gap-1 p-1 text-center active:translate-y-px';
  const content = (
    <>
      <span className={cn('size-12 bg-current', iconClassName)} />
      <span className="bg-bar text-bar-text px-1 whitespace-nowrap">{label}</span>
    </>
  );

  if (href) {
    return (
      <a href={href} target="_blank" rel="noreferrer" className={layoutClass}>
        {content}
      </a>
    );
  }

  return (
    <div aria-hidden="true" className={layoutClass}>
      {content}
    </div>
  );
}
