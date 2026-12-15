import type { JSX } from 'react';
import { PixelIcon } from '@/components/PixelIcon';

type SkinMarksProps = Readonly<{ unsaved: boolean; active: boolean; status: string }>;

export function SkinMarks({ unsaved, active, status }: SkinMarksProps): JSX.Element | null {
  if (!unsaved && !active) return null;

  return (
    <div className="flex h-6 items-center gap-2">
      {unsaved ? <span className="bg-ink size-2 flex-none rounded-full" title={status} aria-hidden="true" /> : null}
      {active ? (
        <span className="border-line bg-on text-on-ink flex flex-none items-center gap-1 border px-1">
          <PixelIcon name="check" />
          Active
        </span>
      ) : null}
    </div>
  );
}
