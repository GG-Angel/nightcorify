import type { JSX } from 'react';
import { Button } from '@/components/Button';
import { useCurrentTime } from '@/hooks/use-current-time';

export function Taskbar(): JSX.Element {
  const now = useCurrentTime();
  const clockText = now.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

  return (
    <footer
      aria-hidden="true"
      className="border-line bg-chrome shadow-key fixed inset-x-0 bottom-0 flex h-9 items-center gap-1 border-t px-1"
    >
      <Button size="large" tabIndex={-1} icon="music">
        Start
      </Button>
      <span className="bg-shade mx-1 h-6 w-px" />
      <Button size="large" tabIndex={-1} aria-pressed="true" className="w-48 justify-items-start">
        nightcorify
      </Button>
      <time dateTime={now.toISOString()} className="border-shade ml-auto flex h-7 items-center border px-3">
        {clockText}
      </time>
    </footer>
  );
}
